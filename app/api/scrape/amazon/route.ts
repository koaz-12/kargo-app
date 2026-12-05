import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import * as cheerio from 'cheerio';
import { extractAmazonAsin, getAmazonProductUrl } from '@/utils/amazon';

let chromium: any;

function parsePriceText(raw: string | undefined | null): number | null {
    if (!raw) return null;
    const cleaned = raw.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
    if (!cleaned) return null;
    const num = parseFloat(cleaned[1]);
    return Number.isFinite(num) && num > 0 ? num : null;
}

export async function POST(req: NextRequest) {
    try {
        const cookieStore = cookies();
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    get(name: string) {
                        return cookieStore.get(name)?.value;
                    },
                },
            }
        );

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json();
        const rawInput = body?.url || body?.asin || '';
        const asin = extractAmazonAsin(rawInput);

        if (!asin) {
            return NextResponse.json(
                { error: 'No se pudo detectar un ASIN válido de Amazon en esa URL.' },
                { status: 400 }
            );
        }

        const targetUrl = getAmazonProductUrl(asin);

        let browser: any;
        try {
            if (process.env.NODE_ENV === 'production') {
                if (!chromium) chromium = require('@sparticuz/chromium');
                const puppeteerCore = require('puppeteer-core');
                browser = await puppeteerCore.launch({
                    args: chromium.args,
                    defaultViewport: chromium.defaultViewport,
                    executablePath: await chromium.executablePath(),
                    headless: chromium.headless,
                    ignoreHTTPSErrors: true,
                });
            } else {
                const puppeteer = require('puppeteer-extra');
                const StealthPlugin = require('puppeteer-extra-plugin-stealth');
                puppeteer.use(StealthPlugin());

                browser = await puppeteer.launch({
                    headless: 'new',
                    args: [
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-blink-features=AutomationControlled',
                        '--window-size=1920,1080',
                    ],
                });
            }

            const page = await browser.newPage();
            await page.setViewport({ width: 1920, height: 1080 });
            await page.setUserAgent(
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
            );
            await page.setExtraHTTPHeaders({
                'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            });

            await page.setRequestInterception(true);
            page.on('request', (intercepted: any) => {
                const resourceType = intercepted.resourceType();
                if (['image', 'font', 'stylesheet', 'media'].includes(resourceType)) {
                    intercepted.abort();
                } else {
                    intercepted.continue();
                }
            });

            try {
                await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 22000 });
                await new Promise((r) => setTimeout(r, 1500));
            } catch (navErr) {
                console.warn('Amazon navigation timeout, parsing partial HTML:', navErr);
            }

            const html = await page.content();
            await browser.close();
            browser = null;

            const isBlocked =
                html.includes('Type the characters you see in this image') ||
                html.includes('/errors/validateCaptcha') ||
                html.includes('Sorry, we just need to make sure you\'re not a robot');

            if (isBlocked) {
                return NextResponse.json(
                    {
                        blocked: true,
                        asin,
                        url: targetUrl,
                        error: 'Amazon pidió verificación anti-bot (CAPTCHA). Puedes ingresar el precio manual o abrir Keepa.',
                    },
                    { status: 200 }
                );
            }

            const $ = cheerio.load(html);

            const title =
                $('#productTitle').text().trim() ||
                $('meta[name="title"]').attr('content')?.replace(/^Amazon\.com\s*:\s*/i, '').trim() ||
                $('h1').first().text().trim() ||
                `Producto Amazon (${asin})`;

            const imageUrl =
                $('#landingImage').attr('data-old-hires') ||
                $('#landingImage').attr('src') ||
                $('#imgBlkFront').attr('src') ||
                $('meta[property="og:image"]').attr('content') ||
                '';

            const priceSelectors = [
                '#corePriceDisplay_desktop_feature_div .a-price .a-offscreen',
                '#corePrice_feature_div .a-price .a-offscreen',
                '#apex_desktop .a-price .a-offscreen',
                '#price_inside_buybox',
                '#priceblock_ourprice',
                '#priceblock_dealprice',
                '.a-price .a-offscreen',
            ];

            let price: number | null = null;
            for (const sel of priceSelectors) {
                const text = $(sel).first().text().trim();
                const parsed = parsePriceText(text);
                if (parsed !== null) {
                    price = parsed;
                    break;
                }
            }

            return NextResponse.json({
                blocked: false,
                asin,
                url: targetUrl,
                title,
                imageUrl,
                price,
            });
        } finally {
            if (browser) {
                await browser.close().catch(() => {});
            }
        }
    } catch (error: any) {
        console.error('Amazon scrape error:', error);
        return NextResponse.json(
            { error: error?.message || 'Error consultando Amazon' },
            { status: 500 }
        );
    }
}

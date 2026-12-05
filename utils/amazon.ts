export function extractAmazonAsin(input: string): string | null {
    const trimmed = (input || '').trim();
    if (!trimmed) return null;

    // Raw 10-char ASIN (alphanumeric, starts with B0 or 10 digits/letters)
    if (/^[A-Z0-9]{10}$/i.test(trimmed)) {
        return trimmed.toUpperCase();
    }

    // Common Amazon URL patterns: /dp/ASIN, /gp/product/ASIN, /gp/aw/d/ASIN, /ASIN/
    const patterns = [
        /\/dp\/([A-Z0-9]{10})/i,
        /\/gp\/product\/([A-Z0-9]{10})/i,
        /\/gp\/aw\/d\/([A-Z0-9]{10})/i,
        /\/product\/([A-Z0-9]{10})/i,
        /[?&]asin=([A-Z0-9]{10})/i,
    ];

    for (const pattern of patterns) {
        const match = trimmed.match(pattern);
        if (match && match[1]) {
            return match[1].toUpperCase();
        }
    }

    return null;
}

export function getAmazonProductUrl(asin: string): string {
    return `https://www.amazon.com/dp/${asin.toUpperCase()}`;
}

export function getKeepaUrl(asin: string): string {
    return `https://keepa.com/#!product/1-${asin.toUpperCase()}`;
}

export function getCamelCamelCamelUrl(asin: string): string {
    return `https://camelcamelcamel.com/product/${asin.toUpperCase()}`;
}

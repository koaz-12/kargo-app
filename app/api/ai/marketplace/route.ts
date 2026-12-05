import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function POST(req: NextRequest) {
    try {
        // 1. Verify User Authentication via Supabase
        const cookieStore = cookies();
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    get(name: string) { return cookieStore.get(name)?.value; },
                },
            }
        );

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ error: 'No autorizado. Debes iniciar sesión para usar la IA.' }, { status: 401 });
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return NextResponse.json({ 
                error: 'GEMINI_API_KEY no está configurada en las variables de entorno (.env.local).' 
            }, { status: 400 });
        }

        const body = await req.json();
        const { productName, details, price, mode = 'single' } = body;

        if (!productName || typeof productName !== 'string' || !productName.trim()) {
            return NextResponse.json({ error: 'El nombre o descripción del producto es requerido.' }, { status: 400 });
        }

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({
            model: 'gemini-1.5-flash',
            generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.7,
            },
        });

        let prompt = '';

        if (mode === 'variations') {
            prompt = `Actúa como un Copywriter Experto en Ventas y SEO para Facebook Marketplace.
Genera exactamente 3 variaciones de publicación persuasivas y distintas (Variación 1: Enfoque Oferta/Urgencia, Variación 2: Enfoque Beneficios y Calidad, Variación 3: Enfoque Directo y Simple) para el siguiente producto:
Producto: "${productName.trim()}"
${details ? `Detalles adicionales: "${details.trim()}"` : ''}
${price ? `Precio de referencia: ${price}` : ''}

REGLAS ESTRICTAS:
1. Títulos llamativos con palabras clave reales de búsqueda en Marketplace.
2. Descripciones bien estructuradas con viñetas (✅, 🔥, 📦), emojis atractivos, estado del producto y llamado a la acción.
3. Para CADA variación, genera un array "tags" con EXACTAMENTE 20 etiquetas relevantes, en minúsculas y SIN el símbolo '#' (ej: ["smartwatch", "reloj", "oferta", ...]).
4. El precio debe ser un número entero o decimal sin símbolos ni comas.

Devuelve ESTRICTAMENTE un JSON con esta estructura (un array de 3 objetos):
[
  {
    "title": "Título Variante 1",
    "price": ${price || 1500},
    "description": "Descripción con viñetas...",
    "tags": ["tag1", "tag2", "...", "tag20"]
  }
]`;
        } else if (mode === 'batch') {
            prompt = `Actúa como un Copywriter Experto en Ventas y SEO para Facebook Marketplace.
Para cada uno de los productos listados a continuación, genera una plantilla de venta optimizada e independiente:
Lista de productos:
"${productName.trim()}"
${details ? `Detalles adicionales: "${details.trim()}"` : ''}

REGLAS ESTRICTAS:
1. Títulos llamativos con palabras clave reales de búsqueda en Marketplace.
2. Descripciones bien estructuradas con viñetas (✅, 🔥, 📦), emojis atractivos, estado del producto y llamado a la acción.
3. Para CADA producto, genera un array "tags" con EXACTAMENTE 20 etiquetas relevantes, en minúsculas y SIN el símbolo '#' (ej: ["producto", "oferta", ...]).
4. El precio debe ser un número entero o decimal sugerido o el especificado.

Devuelve ESTRICTAMENTE un JSON con esta estructura (un array de objetos, uno por cada producto):
[
  {
    "title": "Título del Producto",
    "price": 1500,
    "description": "Descripción persuasiva...",
    "tags": ["tag1", "tag2", "...", "tag20"]
  }
]`;
        } else {
            // mode === 'single'
            prompt = `Actúa como un Copywriter Experto en Ventas y SEO para Facebook Marketplace.
Genera la publicación perfecta y altamente vendedora para este producto:
Producto: "${productName.trim()}"
${details ? `Detalles adicionales: "${details.trim()}"` : ''}
${price ? `Precio de referencia: ${price}` : ''}

REGLAS ESTRICTAS:
1. Título llamativo y optimizado para el algoritmo de búsqueda de Facebook Marketplace.
2. Descripción persuasiva estructurada con viñetas (✅, 🔥, 📦), emojis atractivos, estado del producto, condiciones de entrega y llamada a la acción ("Escríbeme para coordinar").
3. Genera un array "tags" con EXACTAMENTE 20 etiquetas de búsqueda relevantes en minúsculas y SIN el símbolo '#' (ej: ["smartwatch", "reloj", "oferta", ...]).
4. El precio debe ser un número (si se especificó, consérvalo; si no, sugiere uno competitivo).

Devuelve ESTRICTAMENTE un objeto JSON con este formato:
{
  "title": "Título optimizado",
  "price": ${price || 1500},
  "description": "Descripción persuasiva...",
  "tags": ["tag1", "tag2", "...", "tag20"]
}`;
        }

        const result = await model.generateContent(prompt);
        const responseText = result.response.text();

        // Safe JSON parsing
        const cleanJson = responseText.replace(/```json\n?/, '').replace(/```\n?/, '').trim();
        const parsedData = JSON.parse(cleanJson);

        return NextResponse.json({
            success: true,
            data: parsedData
        });
    } catch (error: any) {
        console.error('Error generating AI listing:', error);
        return NextResponse.json({
            error: error.message || 'Error al procesar la solicitud con Gemini AI.'
        }, { status: 500 });
    }
}

import { createClient } from '@/lib/supabase/server';
import TeammateCountClient, { ConteoProductItem } from '@/components/catalogo/TeammateCountClient';

export const dynamic = 'force-dynamic';

export default async function CatalogoConteoPage() {
    const supabase = await createClient();

    const { data, error } = await supabase
        .from('products')
        .select('id, name, sku, image_url, status')
        .in('status', ['RECEIVED', 'ORDERED'])
        .order('name', { ascending: true });

    if (error) {
        console.error('Error fetching teammate count list:', error);
    }

    const products: ConteoProductItem[] = (data || []) as ConteoProductItem[];

    return <TeammateCountClient products={products} />;
}

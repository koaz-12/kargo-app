import { createClient } from '@/lib/supabase/server';
import CuadreClient, { CuadreProductItem } from '@/components/inventory/CuadreClient';

export const dynamic = 'force-dynamic';

export default async function InventoryCuadrePage({
    searchParams,
}: {
    searchParams?: { data?: string };
}) {
    const supabase = await createClient();

    const { data, error } = await supabase
        .from('products')
        .select('id, name, sku, image_url, status')
        .eq('status', 'RECEIVED')
        .order('name', { ascending: true });

    if (error) {
        console.error('Error loading products for cuadre:', error);
    }

    const products: CuadreProductItem[] = (data || []) as CuadreProductItem[];

    return (
        <CuadreClient
            products={products}
            initialDataParam={searchParams?.data}
        />
    );
}

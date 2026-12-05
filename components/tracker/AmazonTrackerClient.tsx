'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft,
    BarChart3,
    Calculator,
    Check,
    ExternalLink,
    History,
    Loader2,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Tag,
    Trash2,
    TrendingDown,
    TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseClient';
import {
    extractAmazonAsin,
    getAmazonProductUrl,
    getCamelCamelCamelUrl,
    getKeepaUrl,
} from '@/utils/amazon';

interface PriceHistoryPoint {
    id: string;
    price: number;
    source: 'SCRAPE' | 'MANUAL';
    recorded_at: string;
}

interface WatchlistItem {
    id: string;
    asin: string;
    url: string;
    title: string;
    image_url?: string | null;
    current_price?: number | null;
    previous_price?: number | null;
    target_price?: number | null;
    lowest_price?: number | null;
    highest_price?: number | null;
    currency: string;
    notes?: string | null;
    last_checked_at?: string | null;
    created_at: string;
    amazon_price_history?: PriceHistoryPoint[];
}

export default function AmazonTrackerClient() {
    const [items, setItems] = useState<WatchlistItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [missingTable, setMissingTable] = useState(false);

    // Add form
    const [showAddForm, setShowAddForm] = useState(false);
    const [urlInput, setUrlInput] = useState('');
    const [targetPriceInput, setTargetPriceInput] = useState('');
    const [manualPriceInput, setManualPriceInput] = useState('');
    const [notesInput, setNotesInput] = useState('');
    const [isAdding, setIsAdding] = useState(false);

    // Refresh / edit states
    const [refreshingId, setRefreshingId] = useState<string | null>(null);
    const [isRefreshingAll, setIsRefreshingAll] = useState(false);
    const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
    const [editPriceValue, setEditPriceValue] = useState('');
    const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    const loadWatchlist = useCallback(async () => {
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from('amazon_watchlist')
                .select('*, amazon_price_history(id, price, source, recorded_at)')
                .order('created_at', { ascending: false });

            if (error) {
                if (
                    error.code === '42P01' ||
                    error.code === 'PGRST205' ||
                    error.message?.includes('amazon_watchlist')
                ) {
                    setMissingTable(true);
                } else {
                    throw error;
                }
                setItems([]);
                return;
            }

            setMissingTable(false);
            const normalized = ((data || []) as WatchlistItem[]).map((item) => ({
                ...item,
                amazon_price_history: (item.amazon_price_history || []).sort(
                    (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
                ),
            }));
            setItems(normalized);
        } catch (err) {
            console.error('Error loading amazon_watchlist:', err);
            toast.error('Error cargando la lista de seguimiento');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadWatchlist();
    }, [loadWatchlist]);

    const handleAddProduct = async (e: React.FormEvent) => {
        e.preventDefault();
        const asin = extractAmazonAsin(urlInput);
        if (!asin) {
            toast.error('Pega una URL de Amazon válida o un ASIN de 10 caracteres.');
            return;
        }

        setIsAdding(true);
        try {
            const canonicalUrl = getAmazonProductUrl(asin);
            let scrapedTitle = `Producto Amazon (${asin})`;
            let scrapedImage: string | null = null;
            let scrapedPrice: number | null = null;

            const manualPrice = manualPriceInput ? parseFloat(manualPriceInput) : null;
            const targetPrice = targetPriceInput ? parseFloat(targetPriceInput) : null;

            // Try scraping Amazon first
            try {
                const res = await fetch('/api/scrape/amazon', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: canonicalUrl }),
                });
                const json = await res.json();
                if (res.ok && !json.blocked) {
                    if (json.title) scrapedTitle = json.title;
                    if (json.imageUrl) scrapedImage = json.imageUrl;
                    if (typeof json.price === 'number' && json.price > 0) scrapedPrice = json.price;
                } else if (json.blocked) {
                    toast.warning('Amazon pidió CAPTCHA; se guardó con tus datos manuales.');
                }
            } catch {
                toast.warning('No se pudo consultar Amazon ahora; se guardó en la lista.');
            }

            const finalPrice =
                manualPrice !== null && !isNaN(manualPrice) && manualPrice > 0
                    ? manualPrice
                    : scrapedPrice;
            const source: 'SCRAPE' | 'MANUAL' =
                manualPrice !== null && !isNaN(manualPrice) && manualPrice > 0
                    ? 'MANUAL'
                    : 'SCRAPE';

            const { data: inserted, error: insertError } = await supabase
                .from('amazon_watchlist')
                .insert({
                    asin,
                    url: canonicalUrl,
                    title: scrapedTitle,
                    image_url: scrapedImage,
                    current_price: finalPrice,
                    previous_price: null,
                    target_price: targetPrice !== null && !isNaN(targetPrice) ? targetPrice : null,
                    lowest_price: finalPrice,
                    highest_price: finalPrice,
                    notes: notesInput.trim() || null,
                    last_checked_at: finalPrice ? new Date().toISOString() : null,
                })
                .select()
                .single();

            if (insertError) throw insertError;

            if (inserted && finalPrice !== null && finalPrice > 0) {
                await supabase.from('amazon_price_history').insert({
                    watchlist_id: inserted.id,
                    price: finalPrice,
                    source,
                });
            }

            toast.success('Producto agregado al seguimiento');
            setUrlInput('');
            setTargetPriceInput('');
            setManualPriceInput('');
            setNotesInput('');
            setShowAddForm(false);
            await loadWatchlist();
        } catch (err: any) {
            console.error('Error adding to watchlist:', err);
            toast.error(err?.message || 'Error al guardar el producto');
        } finally {
            setIsAdding(false);
        }
    };

    const recordNewPrice = async (
        item: WatchlistItem,
        newPrice: number,
        source: 'SCRAPE' | 'MANUAL',
        extraUpdates?: { title?: string; image_url?: string | null }
    ) => {
        const prevPrice = item.current_price ?? null;
        const lowest =
            item.lowest_price != null ? Math.min(item.lowest_price, newPrice) : newPrice;
        const highest =
            item.highest_price != null ? Math.max(item.highest_price, newPrice) : newPrice;

        const { error: updateErr } = await supabase
            .from('amazon_watchlist')
            .update({
                current_price: newPrice,
                previous_price: prevPrice !== newPrice ? prevPrice : item.previous_price,
                lowest_price: lowest,
                highest_price: highest,
                last_checked_at: new Date().toISOString(),
                ...(extraUpdates?.title ? { title: extraUpdates.title } : {}),
                ...(extraUpdates?.image_url ? { image_url: extraUpdates.image_url } : {}),
            })
            .eq('id', item.id);

        if (updateErr) throw updateErr;

        await supabase.from('amazon_price_history').insert({
            watchlist_id: item.id,
            price: newPrice,
            source,
        });
    };

    const handleRefreshOne = async (item: WatchlistItem, silent = false) => {
        setRefreshingId(item.id);
        try {
            const res = await fetch('/api/scrape/amazon', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: item.url }),
            });
            const json = await res.json();

            if (!res.ok || json.blocked) {
                if (!silent) {
                    toast.warning(json.error || 'Amazon bloqueó la consulta; usa precio manual o Keepa.');
                }
                return false;
            }

            if (typeof json.price !== 'number' || json.price <= 0) {
                if (!silent) {
                    toast.warning('No se encontró precio en la página; actualiza manual o revisa Keepa.');
                }
                return false;
            }

            await recordNewPrice(item, json.price, 'SCRAPE', {
                title: json.title,
                image_url: json.imageUrl,
            });

            if (!silent) {
                toast.success(`Precio actualizado: $${json.price.toFixed(2)}`);
                await loadWatchlist();
            }
            return true;
        } catch {
            if (!silent) toast.error('Error consultando Amazon');
            return false;
        } finally {
            setRefreshingId(null);
        }
    };

    const handleRefreshAll = async () => {
        if (!items.length) return;
        setIsRefreshingAll(true);
        let okCount = 0;
        for (const item of items) {
            const ok = await handleRefreshOne(item, true);
            if (ok) okCount++;
        }
        await loadWatchlist();
        setIsRefreshingAll(false);
        toast.info(`Actualizados ${okCount} de ${items.length} productos`);
    };

    const handleSaveManualPrice = async (item: WatchlistItem) => {
        const parsed = parseFloat(editPriceValue);
        if (isNaN(parsed) || parsed <= 0) {
            toast.error('Ingresa un precio válido en USD');
            return;
        }
        try {
            await recordNewPrice(item, parsed, 'MANUAL');
            setEditingPriceId(null);
            setEditPriceValue('');
            toast.success(`Precio manual guardado: $${parsed.toFixed(2)}`);
            await loadWatchlist();
        } catch {
            toast.error('No se pudo actualizar el precio');
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm('¿Eliminar este producto del seguimiento?')) return;
        const { error } = await supabase.from('amazon_watchlist').delete().eq('id', id);
        if (error) {
            toast.error('Error al eliminar');
            return;
        }
        toast.success('Eliminado del seguimiento');
        setItems((prev) => prev.filter((i) => i.id !== id));
    };

    const filteredItems = items.filter((item) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            item.title.toLowerCase().includes(q) ||
            item.asin.toLowerCase().includes(q) ||
            (item.notes || '').toLowerCase().includes(q)
        );
    });

    return (
        <main className="min-h-screen bg-slate-50 pb-28 max-w-md mx-auto">
            <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xl border-b border-slate-200 pl-4 pr-16 pt-5 pb-3">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5">
                        <Link
                            href="/"
                            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <h1 className="text-base font-black text-slate-800 leading-tight">
                                Tracker Amazon
                            </h1>
                            <p className="text-[11px] text-slate-500 font-semibold">
                                Precios + Historial + Keepa / Camel
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={handleRefreshAll}
                            disabled={isRefreshingAll || items.length === 0}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-50 transition-colors"
                            title="Actualizar todos los precios"
                        >
                            <RefreshCw size={16} className={isRefreshingAll ? 'animate-spin' : ''} />
                        </button>
                        <button
                            onClick={() => setShowAddForm((v) => !v)}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                        >
                            <Plus size={15} />
                            Seguir
                        </button>
                    </div>
                </div>

                <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre, ASIN o nota..."
                        className="w-full pl-9 pr-3 py-2 text-xs font-medium bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
            </header>

            <div className="p-4 space-y-3">
                {missingTable && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 space-y-1.5">
                        <p className="font-black">Falta crear la tabla en Supabase</p>
                        <p>
                            Ejecuta la migración <code className="bg-amber-100 px-1 rounded">supabase/migrations/20261205_amazon_price_tracker.sql</code> en el SQL Editor de tu proyecto Supabase y recarga esta página.
                        </p>
                    </div>
                )}

                {showAddForm && (
                    <form
                        onSubmit={handleAddProduct}
                        className="bg-white border border-indigo-200 rounded-2xl p-4 space-y-2.5 shadow-sm"
                    >
                        <p className="text-xs font-black text-slate-800">
                            Agregar producto de Amazon
                        </p>
                        <input
                            type="text"
                            value={urlInput}
                            onChange={(e) => setUrlInput(e.target.value)}
                            placeholder="Pega la URL de Amazon o el ASIN (ej. B0...)"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            required
                            autoFocus
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={targetPriceInput}
                                onChange={(e) => setTargetPriceInput(e.target.value)}
                                placeholder="Precio objetivo (USD)"
                                className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={manualPriceInput}
                                onChange={(e) => setManualPriceInput(e.target.value)}
                                placeholder="Precio manual (opcional)"
                                className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <input
                            type="text"
                            value={notesInput}
                            onChange={(e) => setNotesInput(e.target.value)}
                            placeholder="Notas (ej. esperar cupón o Prime Day)"
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <div className="flex justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setShowAddForm(false)}
                                className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-xl"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={isAdding}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50"
                            >
                                {isAdding && <Loader2 size={13} className="animate-spin" />}
                                {isAdding ? 'Consultando...' : 'Guardar'}
                            </button>
                        </div>
                    </form>
                )}

                {loading ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200 animate-pulse" />
                        ))}
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-200 px-4">
                        <Tag size={36} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-700">Sin productos en seguimiento</p>
                        <p className="text-xs text-slate-400 mt-1">
                            Pulsa &quot;Seguir&quot; y pega un enlace de Amazon para monitorear su precio y ver su gráfica en Keepa o CamelCamelCamel.
                        </p>
                    </div>
                ) : (
                    filteredItems.map((item) => {
                        const hasPrice = typeof item.current_price === 'number' && item.current_price > 0;
                        const hasPrev = typeof item.previous_price === 'number' && item.previous_price > 0;
                        const delta = hasPrice && hasPrev ? item.current_price! - item.previous_price! : 0;
                        const hitTarget =
                            hasPrice &&
                            typeof item.target_price === 'number' &&
                            item.target_price > 0 &&
                            item.current_price! <= item.target_price;
                        const history = item.amazon_price_history || [];

                        return (
                            <div
                                key={item.id}
                                className={`bg-white border rounded-2xl p-3 shadow-sm space-y-2.5 ${
                                    hitTarget ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200'
                                }`}
                            >
                                <div className="flex gap-3">
                                    {item.image_url ? (
                                        <img
                                            src={item.image_url}
                                            alt={item.title}
                                            className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-100 shrink-0"
                                        />
                                    ) : (
                                        <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-slate-300 shrink-0">
                                            <Tag size={22} />
                                        </div>
                                    )}

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-2">
                                            <a
                                                href={item.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-xs font-extrabold text-slate-800 hover:text-indigo-600 line-clamp-2 leading-snug"
                                            >
                                                {item.title}
                                            </a>
                                            <button
                                                onClick={() => handleDelete(item.id)}
                                                className="p-1 text-slate-300 hover:text-red-500 shrink-0"
                                                title="Eliminar"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                {item.asin}
                                            </span>
                                            {hitTarget && (
                                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                                                    ¡Bajo objetivo!
                                                </span>
                                            )}
                                            {delta !== 0 && (
                                                <span
                                                    className={`inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded ${
                                                        delta < 0
                                                            ? 'bg-emerald-50 text-emerald-700'
                                                            : 'bg-red-50 text-red-600'
                                                    }`}
                                                >
                                                    {delta < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                                                    {delta < 0 ? `-$${Math.abs(delta).toFixed(2)}` : `+$${delta.toFixed(2)}`}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Price row */}
                                <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
                                    <div>
                                        <span className="text-[10px] font-bold text-slate-400 uppercase block">
                                            Precio Actual
                                        </span>
                                        {editingPriceId === item.id ? (
                                            <div className="flex items-center gap-1 mt-0.5">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={editPriceValue}
                                                    onChange={(e) => setEditPriceValue(e.target.value)}
                                                    className="w-20 px-2 py-1 text-xs font-bold border border-indigo-300 rounded-lg"
                                                    autoFocus
                                                />
                                                <button
                                                    onClick={() => handleSaveManualPrice(item)}
                                                    className="p-1 bg-emerald-600 text-white rounded-lg"
                                                    title="Guardar"
                                                >
                                                    <Check size={13} />
                                                </button>
                                            </div>
                                        ) : (
                                            <span className="text-base font-black text-slate-900">
                                                {hasPrice ? `$${item.current_price!.toFixed(2)}` : 'Sin precio'}
                                            </span>
                                        )}
                                    </div>

                                    <div className="text-right text-[11px] text-slate-500 space-y-0.5">
                                        {item.target_price ? (
                                            <div>
                                                Objetivo: <strong className="text-slate-700">${item.target_price.toFixed(2)}</strong>
                                            </div>
                                        ) : null}
                                        {item.lowest_price != null && item.highest_price != null && (
                                            <div className="text-[10px]">
                                                Mín ${item.lowest_price.toFixed(2)} · Máx ${item.highest_price.toFixed(2)}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {item.notes && (
                                    <p className="text-[11px] text-slate-500 italic px-1">{item.notes}</p>
                                )}

                                {/* Actions */}
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <button
                                        onClick={() => handleRefreshOne(item)}
                                        disabled={refreshingId === item.id}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold disabled:opacity-50"
                                    >
                                        <RefreshCw size={12} className={refreshingId === item.id ? 'animate-spin' : ''} />
                                        Actualizar
                                    </button>

                                    <button
                                        onClick={() => {
                                            setEditingPriceId(item.id);
                                            setEditPriceValue(item.current_price ? String(item.current_price) : '');
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                                    >
                                        <Pencil size={12} />
                                        Manual
                                    </button>

                                    <a
                                        href={getKeepaUrl(item.asin)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold"
                                    >
                                        <BarChart3 size={12} />
                                        Keepa
                                    </a>

                                    <a
                                        href={getCamelCamelCamelUrl(item.asin)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 text-[11px] font-bold"
                                    >
                                        <ExternalLink size={12} />
                                        Camel
                                    </a>

                                    <Link
                                        href="/calculator"
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold"
                                        title="Ir a Calculadora"
                                    >
                                        <Calculator size={12} />
                                    </Link>

                                    {history.length > 0 && (
                                        <button
                                            onClick={() =>
                                                setExpandedHistoryId(expandedHistoryId === item.id ? null : item.id)
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold ml-auto"
                                        >
                                            <History size={12} />
                                            {history.length}
                                        </button>
                                    )}
                                </div>

                                {expandedHistoryId === item.id && history.length > 0 && (
                                    <div className="bg-slate-50 rounded-xl p-2.5 space-y-1 border border-slate-100">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase">
                                            Historial reciente
                                        </p>
                                        {history.slice(0, 6).map((pt) => (
                                            <div key={pt.id} className="flex justify-between text-[11px] text-slate-600">
                                                <span>
                                                    {new Date(pt.recorded_at).toLocaleDateString('es-DO', {
                                                        day: '2-digit',
                                                        month: 'short',
                                                    })}{' '}
                                                    <span className="text-[10px] text-slate-400">({pt.source})</span>
                                                </span>
                                                <strong className="text-slate-800">${Number(pt.price).toFixed(2)}</strong>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </main>
    );
}

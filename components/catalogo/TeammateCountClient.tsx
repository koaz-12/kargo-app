'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeft,
    Check,
    Copy,
    Download,
    Link2,
    Minus,
    Package,
    Plus,
    Printer,
    RotateCcw,
    Search,
    Share2,
    Trash2,
    User,
} from 'lucide-react';
import { toast } from 'sonner';
import { getPublicUrl } from '@/utils/imageUrl';
import {
    ConteoExtraItem,
    encodeConteoPayload,
    getConteoItemKey,
} from '@/utils/conteoShare';

export interface ConteoProductItem {
    id: string;
    name: string;
    sku?: string | null;
    image_url?: string | null;
    status: string;
}

interface GroupedItem {
    key: string;
    name: string;
    variant: string;
    imageUrl: string;
    systemQty: number;
    status: string;
}

const STORAGE_KEY = 'kargo_conteo_draft_v1';

export default function TeammateCountClient({ products }: { products: ConteoProductItem[] }) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'RECEIVED' | 'ORDERED' | 'ACTIVE'>('RECEIVED');
    const [countFilter, setCountFilter] = useState<'ALL' | 'COUNTED' | 'UNCOUNTED'>('ALL');
    const [showSystemQty, setShowSystemQty] = useState(true);
    const [teammateName, setTeammateName] = useState('');
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [extraItems, setExtraItems] = useState<ConteoExtraItem[]>([]);
    const [draftLoaded, setDraftLoaded] = useState(false);

    // Quick add extra item form
    const [showExtraForm, setShowExtraForm] = useState(false);
    const [extraName, setExtraName] = useState('');
    const [extraVariant, setExtraVariant] = useState('');
    const [extraQty, setExtraQty] = useState('1');

    const [copied, setCopied] = useState(false);

    // Load draft & ?ciego=1 on mount
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('ciego') === '1') {
            setShowSystemQty(false);
        }

        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed.teammateName) setTeammateName(parsed.teammateName);
                if (parsed.counts && typeof parsed.counts === 'object') setCounts(parsed.counts);
                if (Array.isArray(parsed.extraItems)) setExtraItems(parsed.extraItems);
            }
        } catch {
            // ignore corrupted draft
        } finally {
            setDraftLoaded(true);
        }
    }, []);

    // Auto-save draft to localStorage
    useEffect(() => {
        if (!draftLoaded || typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({ teammateName, counts, extraItems })
            );
        } catch {
            // ignore storage quota issues
        }
    }, [teammateName, counts, extraItems, draftLoaded]);

    const groupedAll = useMemo(() => {
        const filtered = products.filter((p) => {
            if (statusFilter === 'RECEIVED') return p.status === 'RECEIVED';
            if (statusFilter === 'ORDERED') return p.status === 'ORDERED';
            return p.status === 'RECEIVED' || p.status === 'ORDERED';
        });

        const map = new Map<string, GroupedItem>();
        for (const p of filtered) {
            const name = (p.name || 'Sin nombre').trim();
            const variant = (p.sku || '').trim();
            const key = getConteoItemKey(name, variant);
            const resolvedImg = getPublicUrl(p.image_url);

            const existing = map.get(key);
            if (existing) {
                existing.systemQty += 1;
                if (!existing.imageUrl && resolvedImg) {
                    existing.imageUrl = resolvedImg;
                }
            } else {
                map.set(key, {
                    key,
                    name,
                    variant,
                    imageUrl: resolvedImg,
                    systemQty: 1,
                    status: p.status,
                });
            }
        }

        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, [products, statusFilter]);

    const groupedItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return groupedAll.filter((item) => {
            const qty = counts[item.key] || 0;
            if (countFilter === 'COUNTED' && qty <= 0) return false;
            if (countFilter === 'UNCOUNTED' && qty > 0) return false;
            if (!q) return true;
            return (
                item.name.toLowerCase().includes(q) ||
                item.variant.toLowerCase().includes(q)
            );
        });
    }, [groupedAll, counts, countFilter, search]);

    const countedModelCount = useMemo(
        () => groupedAll.filter((item) => (counts[item.key] || 0) > 0).length,
        [groupedAll, counts]
    );

    const totalCounted = useMemo(() => {
        const base = groupedAll.reduce((sum, item) => sum + (counts[item.key] || 0), 0);
        const extra = extraItems.reduce((sum, item) => sum + (item.qty || 0), 0);
        return base + extra;
    }, [groupedAll, counts, extraItems]);

    const setCount = (key: string, value: number) => {
        setCounts((prev) => ({
            ...prev,
            [key]: Math.max(0, value),
        }));
    };

    const handleAddExtra = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = extraName.trim();
        const qtyNum = Math.max(1, parseInt(extraQty || '1', 10) || 1);
        if (!trimmedName) {
            toast.error('Escribe el nombre del artículo');
            return;
        }
        setExtraItems((prev) => [
            ...prev,
            { name: trimmedName, variant: extraVariant.trim(), qty: qtyNum },
        ]);
        setExtraName('');
        setExtraVariant('');
        setExtraQty('1');
        setShowExtraForm(false);
        toast.success('Artículo extra agregado');
    };

    const handleResetDraft = () => {
        if (!window.confirm('¿Reiniciar todos los contadores y limpiar el borrador?')) return;
        setCounts({});
        setExtraItems([]);
        if (typeof window !== 'undefined') {
            window.localStorage.removeItem(STORAGE_KEY);
        }
        toast.success('Conteo reiniciado');
    };

    const handleCopyShareLink = async () => {
        if (typeof window === 'undefined') return;
        const shareUrl = `${window.location.origin}/catalogo/conteo?ciego=1`;
        try {
            await navigator.clipboard.writeText(shareUrl);
            toast.success('Enlace para compañero copiado (modo conteo ciego)');
        } catch {
            toast.error('No se pudo copiar el enlace');
        }
    };

    const buildSummaryText = () => {
        const selected = groupedAll.filter((item) => (counts[item.key] || 0) > 0);
        const target = selected.length > 0 ? selected : groupedAll;
        const lines = target.map((item) => {
            const qty = counts[item.key] || 0;
            const variantPart = item.variant ? ` [${item.variant}]` : '';
            return selected.length > 0
                ? `- ${item.name}${variantPart}: ${qty}`
                : `- ${item.name}${variantPart} (Sistema: ${item.systemQty})`;
        });

        if (extraItems.length > 0) {
            lines.push('');
            lines.push('Artículos adicionales:');
            extraItems.forEach((ex) => {
                const variantPart = ex.variant ? ` [${ex.variant}]` : '';
                lines.push(`- ${ex.name}${variantPart}: ${ex.qty}`);
            });
        }

        const whoLabel = teammateName.trim() ? ` de ${teammateName.trim()}` : '';
        const header = selected.length > 0 || extraItems.length > 0
            ? `Inventario físico${whoLabel} (${totalCounted} uds):`
            : `Listado de artículos (${target.length} modelos):`;

        let cuadreLink = '';
        if (typeof window !== 'undefined' && (selected.length > 0 || extraItems.length > 0)) {
            const compactCounts: Record<string, number> = {};
            selected.forEach((item) => {
                compactCounts[item.key] = counts[item.key] || 0;
            });
            const encoded = encodeConteoPayload({
                who: teammateName.trim() || undefined,
                counts: compactCounts,
                extras: extraItems.length > 0 ? extraItems : undefined,
                ts: new Date().toISOString(),
            });
            cuadreLink = `\n\nCuadre automático:\n${window.location.origin}/inventory/cuadre?data=${encoded}`;
        }

        return `${header}\n${lines.join('\n')}${cuadreLink}`;
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(buildSummaryText());
            setCopied(true);
            toast.success('Resumen y enlace de cuadre copiados');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('No se pudo copiar');
        }
    };

    const handleWhatsApp = () => {
        const text = encodeURIComponent(buildSummaryText());
        window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
    };

    const handleDownloadHTML = () => {
        const escapeHtml = (str: string) =>
            str
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');

        const cardsHtml = groupedAll
            .map((item, idx) => {
                const imgHtml = item.imageUrl
                    ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" class="thumb" />`
                    : `<div class="thumb placeholder">Sin foto</div>`;
                const variantBadge = item.variant
                    ? `<div class="variant">Variante / SKU: <strong>${escapeHtml(item.variant)}</strong></div>`
                    : `<div class="variant muted">Sin variante / SKU</div>`;
                return `
                <div class="card" data-name="${escapeHtml(item.name)}" data-variant="${escapeHtml(item.variant)}">
                    ${imgHtml}
                    <div class="info">
                        <div class="name">${escapeHtml(item.name)}</div>
                        ${variantBadge}
                    </div>
                    <div class="counter">
                        <button type="button" onclick="chg(${idx},-1)">-</button>
                        <input id="qty-${idx}" type="number" min="0" value="0" />
                        <button type="button" onclick="chg(${idx},1)">+</button>
                    </div>
                </div>`;
            })
            .join('');

        const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Lista de Artículos para Conteo</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 16px 16px 96px; }
  .wrap { max-width: 560px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p.sub { font-size: 13px; color: #64748b; margin: 0 0 14px; }
  .search { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 14px; margin-bottom: 14px; }
  .card { display: flex; align-items: center; gap: 12px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 10px; margin-bottom: 10px; }
  .thumb { width: 60px; height: 60px; border-radius: 10px; object-fit: cover; flex-shrink: 0; background: #f1f5f9; }
  .thumb.placeholder { display: flex; align-items: center; justify-content: center; font-size: 10px; color: #94a3b8; }
  .info { flex: 1; min-width: 0; }
  .name { font-size: 14px; font-weight: 700; line-height: 1.25; }
  .variant { font-size: 12px; color: #4f46e5; margin-top: 3px; }
  .variant.muted { color: #94a3b8; }
  .counter { display: flex; align-items: center; gap: 6px; }
  .counter button { width: 32px; height: 32px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-size: 16px; font-weight: 700; cursor: pointer; }
  .counter input { width: 44px; height: 32px; text-align: center; border: 1px solid #cbd5e1; border-radius: 8px; font-weight: 700; font-size: 14px; }
  .bar { position: fixed; bottom: 0; left: 0; right: 0; background: #0f172a; padding: 12px 16px; display: flex; justify-content: center; gap: 10px; }
  .btn { border: none; border-radius: 10px; padding: 10px 16px; font-weight: 700; font-size: 13px; cursor: pointer; color: #fff; background: #10b981; }
  .btn.sec { background: #334155; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Lista de Artículos (${groupedAll.length})</h1>
  <p class="sub">Marca la cantidad que tienes de cada artículo y envíala por WhatsApp.</p>
  <input class="search" type="search" placeholder="Buscar artículo o variante..." oninput="filtrar(this.value)" />
  <div id="list">${cardsHtml}</div>
</div>
<div class="bar">
  <button class="btn sec" onclick="copiar()">Copiar</button>
  <button class="btn" onclick="enviarWA()">Enviar por WhatsApp</button>
</div>
<script>
function chg(i,d){var el=document.getElementById('qty-'+i);el.value=Math.max(0,(parseInt(el.value||'0',10)||0)+d);}
function filtrar(q){q=q.toLowerCase();document.querySelectorAll('.card').forEach(function(c){var txt=(c.dataset.name+' '+c.dataset.variant).toLowerCase();c.style.display=txt.includes(q)?'flex':'none';});}
function resumen(){var lines=[];var total=0;document.querySelectorAll('.card').forEach(function(c,i){var v=parseInt(document.getElementById('qty-'+i).value||'0',10)||0;if(v>0){total+=v;var vr=c.dataset.variant?' ['+c.dataset.variant+']':'';lines.push('- '+c.dataset.name+vr+': '+v);}});return lines.length?('Mi inventario ('+total+' uds):\\n'+lines.join('\\n')):'No se marcaron unidades.';}
function copiar(){navigator.clipboard.writeText(resumen()).then(function(){alert('Lista copiada');});}
function enviarWA(){window.open('https://wa.me/?text='+encodeURIComponent(resumen()),'_blank');}
</script>
</body>
</html>`;

        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lista_articulos_${new Date().toISOString().split('T')[0]}.html`;
        a.click();
        window.URL.revokeObjectURL(url);
        toast.success('Archivo HTML descargado para compartir');
    };

    return (
        <main className="min-h-screen bg-slate-50 pb-24 max-w-md mx-auto">
            <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xl border-b border-slate-200 px-4 pt-4 pb-3">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5">
                        <Link
                            href="/inventory"
                            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <h1 className="text-base font-black text-slate-800 leading-tight">Lista para Compañero</h1>
                            <p className="text-[11px] text-slate-500 font-semibold">
                                {groupedAll.length} modelos · Guardado automático
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1 print:hidden">
                        <button
                            onClick={handleCopyShareLink}
                            className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors"
                            title="Copiar enlace para compañero (modo ciego)"
                        >
                            <Link2 size={16} />
                        </button>
                        <button
                            onClick={handleDownloadHTML}
                            className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors"
                            title="Descargar HTML interactivo"
                        >
                            <Download size={16} />
                        </button>
                        <button
                            onClick={() => window.print()}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                            title="Imprimir o PDF"
                        >
                            <Printer size={16} />
                        </button>
                        <button
                            onClick={handleResetDraft}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 transition-colors"
                            title="Reiniciar conteo"
                        >
                            <RotateCcw size={16} />
                        </button>
                    </div>
                </div>

                {/* Teammate Name + Search */}
                <div className="grid grid-cols-5 gap-2 mb-2.5 print:hidden">
                    <div className="relative col-span-2">
                        <User size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={teammateName}
                            onChange={(e) => setTeammateName(e.target.value)}
                            placeholder="Tu nombre"
                            className="w-full pl-8 pr-2 py-2 text-xs font-semibold bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                    <div className="relative col-span-3">
                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar artículo o SKU..."
                            className="w-full pl-8 pr-2.5 py-2 text-xs font-medium bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                </div>

                {/* Filters row */}
                <div className="flex items-center justify-between gap-2 print:hidden">
                    <div className="flex bg-slate-100 p-0.5 rounded-lg text-[10px] font-bold">
                        <button
                            onClick={() => setCountFilter('ALL')}
                            className={`px-2 py-1 rounded-md transition-colors ${countFilter === 'ALL' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                        >
                            Todos ({groupedAll.length})
                        </button>
                        <button
                            onClick={() => setCountFilter('COUNTED')}
                            className={`px-2 py-1 rounded-md transition-colors ${countFilter === 'COUNTED' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'}`}
                        >
                            Contados ({countedModelCount})
                        </button>
                        <button
                            onClick={() => setCountFilter('UNCOUNTED')}
                            className={`px-2 py-1 rounded-md transition-colors ${countFilter === 'UNCOUNTED' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                        >
                            Sin contar
                        </button>
                    </div>

                    <div className="flex items-center gap-1">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value as 'RECEIVED' | 'ORDERED' | 'ACTIVE')}
                            className="text-[10px] font-bold text-slate-600 bg-slate-100 rounded-lg px-2 py-1 border-none focus:outline-none"
                        >
                            <option value="RECEIVED">En Stock</option>
                            <option value="ORDERED">Por Recibir</option>
                            <option value="ACTIVE">Todos</option>
                        </select>
                        <button
                            onClick={() => setShowSystemQty((v) => !v)}
                            className="text-[10px] font-bold text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg bg-slate-100"
                        >
                            {showSystemQty ? 'Ocultar' : 'Ver sist.'}
                        </button>
                    </div>
                </div>
            </header>

            <div className="p-4 space-y-2.5">
                {groupedItems.length === 0 ? (
                    <div className="py-14 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                        <Package size={36} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-600">No hay artículos en esta vista</p>
                    </div>
                ) : (
                    groupedItems.map((item) => {
                        const qty = counts[item.key] || 0;
                        return (
                            <div
                                key={item.key}
                                className="bg-white border border-slate-200/80 rounded-2xl p-2.5 flex items-center gap-3 shadow-sm"
                            >
                                {item.imageUrl ? (
                                    <img
                                        src={item.imageUrl}
                                        alt={item.name}
                                        className="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0 border border-slate-100"
                                    />
                                ) : (
                                    <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-slate-300 shrink-0">
                                        <Package size={24} />
                                    </div>
                                )}

                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-extrabold text-slate-800 leading-snug line-clamp-2">
                                        {item.name}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                        {item.variant ? (
                                            <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                                                {item.variant}
                                            </span>
                                        ) : (
                                            <span className="text-[10px] font-semibold text-slate-400">
                                                Sin variante/SKU
                                            </span>
                                        )}
                                        {showSystemQty && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                                Sist: {item.systemQty}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0 print:hidden">
                                    <button
                                        onClick={() => setCount(item.key, qty - 1)}
                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                                        aria-label="Restar"
                                    >
                                        <Minus size={13} />
                                    </button>
                                    <input
                                        type="number"
                                        min={0}
                                        value={qty}
                                        onChange={(e) => setCount(item.key, parseInt(e.target.value || '0', 10) || 0)}
                                        className={`w-10 h-7 text-center text-xs font-black rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${qty > 0 ? 'border-emerald-400 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-700'}`}
                                    />
                                    <button
                                        onClick={() => setCount(item.key, qty + 1)}
                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                                        aria-label="Sumar"
                                    >
                                        <Plus size={13} />
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}

                {/* Extra non-listed items */}
                <div className="pt-2 print:hidden">
                    {extraItems.length > 0 && (
                        <div className="space-y-2 mb-2.5">
                            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">
                                Artículos adicionales ({extraItems.length})
                            </p>
                            {extraItems.map((ex, idx) => (
                                <div
                                    key={`${ex.name}-${idx}`}
                                    className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate">{ex.name}</p>
                                        {ex.variant && (
                                            <span className="text-[10px] font-semibold text-amber-700">{ex.variant}</span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-xs font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                                            {ex.qty} uds
                                        </span>
                                        <button
                                            onClick={() => setExtraItems((prev) => prev.filter((_, i) => i !== idx))}
                                            className="p-1 text-slate-400 hover:text-red-500"
                                            aria-label="Quitar"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {!showExtraForm ? (
                        <button
                            onClick={() => setShowExtraForm(true)}
                            className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600 hover:bg-white hover:border-indigo-300 hover:text-indigo-600 transition-colors flex items-center justify-center gap-1.5"
                        >
                            <Plus size={14} />
                            Agregar artículo que no está en la lista
                        </button>
                    ) : (
                        <form onSubmit={handleAddExtra} className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2 shadow-sm">
                            <p className="text-xs font-bold text-slate-700">Artículo adicional</p>
                            <input
                                type="text"
                                value={extraName}
                                onChange={(e) => setExtraName(e.target.value)}
                                placeholder="Nombre del producto"
                                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                autoFocus
                            />
                            <div className="grid grid-cols-3 gap-2">
                                <input
                                    type="text"
                                    value={extraVariant}
                                    onChange={(e) => setExtraVariant(e.target.value)}
                                    placeholder="Color / variante"
                                    className="col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                <input
                                    type="number"
                                    min={1}
                                    value={extraQty}
                                    onChange={(e) => setExtraQty(e.target.value)}
                                    placeholder="Cant."
                                    className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setShowExtraForm(false)}
                                    className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-lg"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                                >
                                    Agregar
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>

            <div className="fixed bottom-3 left-0 right-0 max-w-md mx-auto px-4 z-30 print:hidden">
                <div className="bg-slate-900 text-white rounded-2xl p-2.5 shadow-2xl flex items-center justify-between gap-2 border border-slate-700">
                    <div className="pl-2">
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Contados</span>
                        <span className="text-sm font-black">{totalCounted} uds</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={handleCopy}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold transition-colors"
                        >
                            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                            Copiar
                        </button>
                        <button
                            onClick={handleWhatsApp}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-xs font-bold transition-colors"
                        >
                            <Share2 size={14} />
                            WhatsApp
                        </button>
                    </div>
                </div>
            </div>
        </main>
    );
}

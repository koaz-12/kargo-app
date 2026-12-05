'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Copy, Download, Minus, Package, Plus, Printer, Search, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { getPublicUrl } from '@/utils/imageUrl';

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

export default function TeammateCountClient({ products }: { products: ConteoProductItem[] }) {
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'RECEIVED' | 'ORDERED' | 'ACTIVE'>('RECEIVED');
    const [showSystemQty, setShowSystemQty] = useState(true);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [copied, setCopied] = useState(false);

    const groupedItems = useMemo(() => {
        const filtered = products.filter((p) => {
            if (statusFilter === 'RECEIVED') return p.status === 'RECEIVED';
            if (statusFilter === 'ORDERED') return p.status === 'ORDERED';
            return p.status === 'RECEIVED' || p.status === 'ORDERED';
        });

        const map = new Map<string, GroupedItem>();
        for (const p of filtered) {
            const name = (p.name || 'Sin nombre').trim();
            const variant = (p.sku || '').trim();
            const key = `${name.toLowerCase()}__${variant.toLowerCase()}`;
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

        const q = search.trim().toLowerCase();
        return Array.from(map.values())
            .filter((item) => {
                if (!q) return true;
                return (
                    item.name.toLowerCase().includes(q) ||
                    item.variant.toLowerCase().includes(q)
                );
            })
            .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, [products, statusFilter, search]);

    const setCount = (key: string, value: number) => {
        setCounts((prev) => ({
            ...prev,
            [key]: Math.max(0, value),
        }));
    };

    const buildSummaryText = () => {
        const selected = groupedItems.filter((item) => (counts[item.key] || 0) > 0);
        const target = selected.length > 0 ? selected : groupedItems;
        const lines = target.map((item) => {
            const qty = counts[item.key] || 0;
            const variantPart = item.variant ? ` [${item.variant}]` : '';
            return selected.length > 0
                ? `- ${item.name}${variantPart}: ${qty}`
                : `- ${item.name}${variantPart} (Sistema: ${item.systemQty})`;
        });
        const totalUnits = selected.reduce((sum, item) => sum + (counts[item.key] || 0), 0);
        const header = selected.length > 0
            ? `Inventario físico (${totalUnits} uds):`
            : `Listado de artículos (${target.length} modelos):`;
        return `${header}\n${lines.join('\n')}`;
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(buildSummaryText());
            setCopied(true);
            toast.success('Resumen copiado al portapapeles');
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

        const cardsHtml = groupedItems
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
  <h1>Lista de Artículos (${groupedItems.length})</h1>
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

    const totalCounted = useMemo(
        () => groupedItems.reduce((sum, item) => sum + (counts[item.key] || 0), 0),
        [groupedItems, counts]
    );

    return (
        <main className="min-h-screen bg-slate-50 pb-28 max-w-md mx-auto">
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
                                {groupedItems.length} modelos · Foto, nombre y variante
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 print:hidden">
                        <button
                            onClick={handleDownloadHTML}
                            className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors"
                            title="Descargar HTML interactivo para enviar por WhatsApp"
                        >
                            <Download size={16} />
                        </button>
                        <button
                            onClick={() => window.print()}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                            title="Imprimir o guardar como PDF"
                        >
                            <Printer size={16} />
                        </button>
                    </div>
                </div>

                <div className="relative mb-2.5 print:hidden">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar artículo o variante/SKU..."
                        className="w-full pl-9 pr-3 py-2 text-xs font-medium bg-slate-100 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>

                <div className="flex items-center justify-between gap-2 print:hidden">
                    <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                        <button
                            onClick={() => setStatusFilter('RECEIVED')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${statusFilter === 'RECEIVED' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                        >
                            En Stock
                        </button>
                        <button
                            onClick={() => setStatusFilter('ORDERED')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${statusFilter === 'ORDERED' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                        >
                            Por Recibir
                        </button>
                        <button
                            onClick={() => setStatusFilter('ACTIVE')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${statusFilter === 'ACTIVE' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                        >
                            Todos
                        </button>
                    </div>

                    <button
                        onClick={() => setShowSystemQty((v) => !v)}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg bg-slate-100"
                    >
                        {showSystemQty ? 'Ocultar cant.' : 'Ver cant.'}
                    </button>
                </div>
            </header>

            <div className="p-4 space-y-2.5">
                {groupedItems.length === 0 ? (
                    <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                        <Package size={36} className="mx-auto text-slate-300 mb-2" />
                        <p className="text-sm font-bold text-slate-600">No hay artículos para mostrar</p>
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
            </div>

            <div className="fixed bottom-16 md:bottom-4 left-0 right-0 max-w-md mx-auto px-4 z-30 print:hidden">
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

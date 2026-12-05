'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, AlertTriangle, Package, ClipboardPaste } from 'lucide-react';
import { getPublicUrl } from '@/utils/imageUrl';
import {
    ConteoReportPayload,
    decodeConteoPayload,
    getConteoItemKey,
} from '@/utils/conteoShare';

export interface CuadreProductItem {
    id: string;
    name: string;
    sku?: string | null;
    image_url?: string | null;
    status: string;
}

interface ComparisonRow {
    key: string;
    name: string;
    variant: string;
    imageUrl: string;
    systemQty: number;
    reportedQty: number;
    diff: number;
}

export default function CuadreClient({
    products,
    initialDataParam,
}: {
    products: CuadreProductItem[];
    initialDataParam?: string;
}) {
    const [rawInput, setRawInput] = useState(initialDataParam || '');
    const [filter, setFilter] = useState<'DIFF' | 'ALL' | 'OK'>('DIFF');

    const parsedReport: ConteoReportPayload | null = useMemo(() => {
        const trimmed = rawInput.trim();
        if (!trimmed) return null;

        // Allow pasting full URL, WhatsApp message containing URL, or raw base64 token
        const match = trimmed.match(/[?&]data=([A-Za-z0-9_-]+)/);
        const token = match ? match[1] : trimmed;
        return decodeConteoPayload(token);
    }, [rawInput]);

    const systemMap = useMemo(() => {
        const map = new Map<
            string,
            { key: string; name: string; variant: string; imageUrl: string; systemQty: number }
        >();
        for (const p of products) {
            if (p.status !== 'RECEIVED') continue;
            const name = (p.name || 'Sin nombre').trim();
            const variant = (p.sku || '').trim();
            const key = getConteoItemKey(name, variant);
            const resolvedImg = getPublicUrl(p.image_url);
            const existing = map.get(key);
            if (existing) {
                existing.systemQty += 1;
                if (!existing.imageUrl && resolvedImg) existing.imageUrl = resolvedImg;
            } else {
                map.set(key, {
                    key,
                    name,
                    variant,
                    imageUrl: resolvedImg,
                    systemQty: 1,
                });
            }
        }
        return map;
    }, [products]);

    const rows: ComparisonRow[] = useMemo(() => {
        if (!parsedReport) return [];
        const allKeys = new Set<string>([
            ...Array.from(systemMap.keys()),
            ...Object.keys(parsedReport.counts || {}),
        ]);

        const list: ComparisonRow[] = [];
        allKeys.forEach((key) => {
            const sys = systemMap.get(key);
            const reportedQty = parsedReport.counts[key] || 0;
            const systemQty = sys?.systemQty || 0;
            const [fallbackName, fallbackVariant] = key.split('__');
            list.push({
                key,
                name: sys?.name || fallbackName || 'Desconocido',
                variant: sys?.variant ?? (fallbackVariant || ''),
                imageUrl: sys?.imageUrl || '',
                systemQty,
                reportedQty,
                diff: reportedQty - systemQty,
            });
        });

        return list.sort((a, b) => {
            const absDiff = Math.abs(b.diff) - Math.abs(a.diff);
            if (absDiff !== 0) return absDiff;
            return a.name.localeCompare(b.name, 'es');
        });
    }, [parsedReport, systemMap]);

    const filteredRows = useMemo(() => {
        if (filter === 'DIFF') return rows.filter((r) => r.diff !== 0);
        if (filter === 'OK') return rows.filter((r) => r.diff === 0);
        return rows;
    }, [rows, filter]);

    const totalSystem = useMemo(
        () => rows.reduce((s, r) => s + r.systemQty, 0),
        [rows]
    );
    const totalReported = useMemo(
        () =>
            rows.reduce((s, r) => s + r.reportedQty, 0) +
            (parsedReport?.extras?.reduce((s, e) => s + (e.qty || 0), 0) || 0),
        [rows, parsedReport]
    );
    const diffCount = useMemo(() => rows.filter((r) => r.diff !== 0).length, [rows]);

    return (
        <main className="min-h-screen bg-slate-50 pb-24 max-w-md mx-auto">
            <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xl border-b border-slate-200 px-4 pt-4 pb-3">
                <div className="flex items-center gap-2.5">
                    <Link
                        href="/inventory"
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                    >
                        <ArrowLeft size={18} />
                    </Link>
                    <div>
                        <h1 className="text-base font-black text-slate-800 leading-tight">
                            Cuadre de Inventario
                        </h1>
                        <p className="text-[11px] text-slate-500 font-semibold">
                            {parsedReport?.who
                                ? `Reporte de: ${parsedReport.who}`
                                : 'Compara el reporte de tu compañero vs sistema'}
                        </p>
                    </div>
                </div>
            </header>

            <div className="p-4 space-y-4">
                {!parsedReport ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
                        <div className="flex items-center gap-2 text-indigo-600">
                            <ClipboardPaste size={18} />
                            <h2 className="text-sm font-bold text-slate-800">
                                Pega el enlace o mensaje de WhatsApp
                            </h2>
                        </div>
                        <p className="text-xs text-slate-500">
                            Cuando tu compañero envíe su conteo desde Lista Compañero, abre el enlace de cuadre o pégalo aquí abajo.
                        </p>
                        <textarea
                            rows={4}
                            value={rawInput}
                            onChange={(e) => setRawInput(e.target.value)}
                            placeholder="Pega aquí el mensaje completo o el enlace ?data=..."
                            className="w-full p-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                ) : (
                    <>
                        {/* Summary */}
                        <div className="grid grid-cols-3 gap-2">
                            <div className="bg-white border border-slate-200 rounded-2xl p-3 text-center">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    Sistema
                                </span>
                                <span className="text-lg font-black text-slate-800">{totalSystem}</span>
                            </div>
                            <div className="bg-white border border-slate-200 rounded-2xl p-3 text-center">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    Reportado
                                </span>
                                <span className="text-lg font-black text-indigo-600">{totalReported}</span>
                            </div>
                            <div className="bg-white border border-slate-200 rounded-2xl p-3 text-center">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    Diferencias
                                </span>
                                <span
                                    className={`text-lg font-black ${diffCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}
                                >
                                    {diffCount}
                                </span>
                            </div>
                        </div>

                        {/* Filter tabs */}
                        <div className="flex bg-slate-200/70 p-1 rounded-xl text-xs font-bold">
                            <button
                                onClick={() => setFilter('DIFF')}
                                className={`flex-1 py-1.5 rounded-lg transition-colors ${filter === 'DIFF' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                            >
                                Diferencias ({diffCount})
                            </button>
                            <button
                                onClick={() => setFilter('ALL')}
                                className={`flex-1 py-1.5 rounded-lg transition-colors ${filter === 'ALL' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
                            >
                                Todos ({rows.length})
                            </button>
                            <button
                                onClick={() => setFilter('OK')}
                                className={`flex-1 py-1.5 rounded-lg transition-colors ${filter === 'OK' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'}`}
                            >
                                OK ({rows.length - diffCount})
                            </button>
                        </div>

                        {/* Rows */}
                        <div className="space-y-2">
                            {filteredRows.length === 0 ? (
                                <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                                    <CheckCircle2 size={32} className="mx-auto text-emerald-400 mb-2" />
                                    <p className="text-sm font-bold text-slate-700">
                                        {filter === 'DIFF' ? '¡Todo cuadra sin diferencias!' : 'Sin artículos en esta vista'}
                                    </p>
                                </div>
                            ) : (
                                filteredRows.map((row) => (
                                    <div
                                        key={row.key}
                                        className="bg-white border border-slate-200 rounded-2xl p-2.5 flex items-center gap-3"
                                    >
                                        {row.imageUrl ? (
                                            <img
                                                src={row.imageUrl}
                                                alt={row.name}
                                                className="w-12 h-12 rounded-xl object-cover bg-slate-100 shrink-0"
                                            />
                                        ) : (
                                            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-300 shrink-0">
                                                <Package size={20} />
                                            </div>
                                        )}

                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-extrabold text-slate-800 truncate">
                                                {row.name}
                                            </p>
                                            {row.variant && (
                                                <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 mt-0.5">
                                                    {row.variant}
                                                </span>
                                            )}
                                            <div className="text-[11px] text-slate-500 mt-0.5 font-medium">
                                                Sistema: <strong>{row.systemQty}</strong> · Reportado: <strong>{row.reportedQty}</strong>
                                            </div>
                                        </div>

                                        <div className="shrink-0">
                                            {row.diff === 0 ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-black">
                                                    <CheckCircle2 size={13} />
                                                    OK
                                                </span>
                                            ) : (
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black ${
                                                        row.diff > 0
                                                            ? 'bg-amber-50 text-amber-700'
                                                            : 'bg-red-50 text-red-700'
                                                    }`}
                                                >
                                                    <AlertTriangle size={13} />
                                                    {row.diff > 0 ? `+${row.diff}` : row.diff}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Extra items reported */}
                        {parsedReport.extras && parsedReport.extras.length > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2">
                                <p className="text-xs font-black text-amber-800 uppercase tracking-wide">
                                    Artículos adicionales no listados ({parsedReport.extras.length})
                                </p>
                                {parsedReport.extras.map((ex, i) => (
                                    <div key={i} className="flex items-center justify-between text-xs bg-white/80 rounded-xl px-3 py-2">
                                        <div>
                                            <span className="font-bold text-slate-800">{ex.name}</span>
                                            {ex.variant && (
                                                <span className="ml-1.5 text-[11px] text-amber-700">[{ex.variant}]</span>
                                            )}
                                        </div>
                                        <span className="font-black text-amber-800">{ex.qty} uds</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}

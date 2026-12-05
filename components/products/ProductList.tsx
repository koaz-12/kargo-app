'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Package, AlertTriangle, X, Trash2, ClipboardList, Wrench } from 'lucide-react';
import { useProductList } from '../../features/inventory/hooks/useProductList';
import InventoryFilterBar from '../../features/inventory/components/InventoryFilterBar';
import InventoryCard from '../../features/inventory/components/InventoryCard';
import { Pagination } from '../ui/Pagination';
import { CreateOrderModal } from '../modals/CreateOrderModal';
import { toast } from 'sonner';
// Inline Modal for guaranteed visibility
function DeleteModal({ isOpen, onClose, onConfirm }: { isOpen: boolean; onClose: () => void; onConfirm: () => void }) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        if (isOpen) document.body.style.overflow = 'hidden';
        else document.body.style.overflow = '';
        return () => { document.body.style.overflow = ''; };
    }, [isOpen]);

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity" onClick={onClose} />
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="bg-red-50 p-6 flex flex-col items-center text-center border-b border-red-100">
                    <div className="w-12 h-12 bg-red-100/50 rounded-full flex items-center justify-center mb-3 text-red-600">
                        <AlertTriangle size={24} strokeWidth={2.5} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800">¿Eliminar Producto?</h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-[200px] leading-relaxed">
                        Esta acción no se puede deshacer. Se perderán todos los datos asociados.
                    </p>
                </div>
                <div className="p-4 grid grid-cols-2 gap-3 bg-white">
                    <button onClick={onClose} className="py-2.5 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 border border-slate-200 transition-colors">
                        Cancelar
                    </button>
                    <button onClick={() => { onConfirm(); onClose(); }} className="py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/30 transition-all active:scale-95">
                        Sí, Eliminar
                    </button>
                </div>
                <button onClick={onClose} className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors">
                    <X size={18} />
                </button>
            </div>
        </div>,
        document.body
    );
}

function MassSoldModal({
    isOpen,
    count,
    onClose,
    onConfirm
}: {
    isOpen: boolean;
    count: number;
    onClose: () => void;
    onConfirm: (options: { mode: 'break_even' | 'fixed' | 'keep'; fixedPrice?: number }) => void;
}) {
    const [mounted, setMounted] = useState(false);
    const [mode, setMode] = useState<'break_even' | 'fixed' | 'keep'>('break_even');
    const [fixedPrice, setFixedPrice] = useState('');

    useEffect(() => {
        setMounted(true);
        if (isOpen) document.body.style.overflow = 'hidden';
        else document.body.style.overflow = '';
        return () => { document.body.style.overflow = ''; };
    }, [isOpen]);

    if (!mounted || !isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (mode === 'fixed') {
            const parsed = parseFloat(fixedPrice);
            if (isNaN(parsed) || parsed < 0) {
                toast.error('Ingresa un precio válido en RD$');
                return;
            }
            onConfirm({ mode: 'fixed', fixedPrice: parsed });
        } else {
            onConfirm({ mode });
        }
        onClose();
    };

    return createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity" onClick={onClose} />
            <form onSubmit={handleSubmit} className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="bg-emerald-50 p-5 border-b border-emerald-100">
                    <h3 className="text-base font-black text-slate-800">Marcar {count} como Vendidos</h3>
                    <p className="text-xs text-slate-500 mt-1">
                        Elige qué precio de venta asignar para que el Beneficio Bruto no salga negativo.
                    </p>
                </div>

                <div className="p-4 space-y-2.5 bg-white">
                    <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${mode === 'break_even' ? 'border-emerald-500 bg-emerald-50/50' : 'border-slate-200 hover:bg-slate-50'}`}>
                        <input
                            type="radio"
                            name="massSoldMode"
                            checked={mode === 'break_even'}
                            onChange={() => setMode('break_even')}
                            className="mt-0.5 accent-emerald-600"
                        />
                        <div>
                            <span className="text-xs font-bold text-slate-800 block">Al costo total (Beneficio RD$ 0)</span>
                            <span className="text-[11px] text-slate-500">Asigna la inversión total a los que no tengan precio. Ideal para cuadrar inventario viejo.</span>
                        </div>
                    </label>

                    <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${mode === 'fixed' ? 'border-emerald-500 bg-emerald-50/50' : 'border-slate-200 hover:bg-slate-50'}`}>
                        <input
                            type="radio"
                            name="massSoldMode"
                            checked={mode === 'fixed'}
                            onChange={() => setMode('fixed')}
                            className="mt-0.5 accent-emerald-600"
                        />
                        <div className="flex-1">
                            <span className="text-xs font-bold text-slate-800 block">Precio fijo para todos (RD$)</span>
                            {mode === 'fixed' && (
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    placeholder="Ej: 1500"
                                    value={fixedPrice}
                                    onChange={(e) => setFixedPrice(e.target.value)}
                                    className="mt-2 w-full px-3 py-1.5 text-sm font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    autoFocus
                                />
                            )}
                        </div>
                    </label>

                    <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${mode === 'keep' ? 'border-emerald-500 bg-emerald-50/50' : 'border-slate-200 hover:bg-slate-50'}`}>
                        <input
                            type="radio"
                            name="massSoldMode"
                            checked={mode === 'keep'}
                            onChange={() => setMode('keep')}
                            className="mt-0.5 accent-emerald-600"
                        />
                        <div>
                            <span className="text-xs font-bold text-slate-800 block">Mantener precio actual</span>
                            <span className="text-[11px] text-slate-500">Solo cambia el estado a Vendido sin tocar precios.</span>
                        </div>
                    </label>
                </div>

                <div className="p-4 pt-2 grid grid-cols-2 gap-3 bg-white">
                    <button type="button" onClick={onClose} className="py-2.5 px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 border border-slate-200 transition-colors">
                        Cancelar
                    </button>
                    <button type="submit" className="py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 transition-all active:scale-95">
                        Confirmar
                    </button>
                </div>

                <button type="button" onClick={onClose} className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:bg-white hover:text-slate-600 transition-colors">
                    <X size={18} />
                </button>
            </form>
        </div>,
        document.body
    );
}

export default function ProductList() {
    const {
        products,
        isLoading,
        isFetching,
        searchTerm, setSearchTerm,
        statusFilter, setStatusFilter,
        sortOption, setSortOption,
        handleDelete,
        // Advanced filters
        selectedPlatforms,
        setSelectedPlatforms,
        platformOptions,
        selectedAccounts, // NEW
        setSelectedAccounts, // NEW
        accountOptions, // NEW
        priceRange,
        setPriceRange,
        // Pagination
        currentPage,
        setCurrentPage,
        totalItems,
        itemsPerPage,
        handleMassUpdateStatus, // NEW
        handleMassGenerateSKU, // NEW
        handleMassDelete, // NEW
        handleRegularizeZeroPriceSold,
        isMassActing // NEW
    } = useProductList();

    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
    const [isMassDeleting, setIsMassDeleting] = useState(false);
    const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
    const [isMassSoldModalOpen, setIsMassSoldModalOpen] = useState(false);

    const executeDelete = async () => {
        if (isMassDeleting && selectedProductIds.length > 0) {
            // Eliminar masivamente
            await handleMassDelete(selectedProductIds);
            setSelectedProductIds([]);
            setIsMassDeleting(false);
            setDeletingId(null);
        } else if (deletingId) {
            handleDelete(deletingId);
            setDeletingId(null);
        }
    };

    const handleSelectProduct = (id: string, isSelected: boolean) => {
        if (isSelected) {
            setSelectedProductIds(prev => [...prev, id]);
        } else {
            setSelectedProductIds(prev => prev.filter(pId => pId !== id));
        }
    };

    const handleSelectAll = () => {
        if (selectedProductIds.length === products.length) {
            setSelectedProductIds([]);
        } else {
            setSelectedProductIds(products.map(p => p.id));
        }
    };

    // CSV LOGIC OMITTED FOR BREVITY (Keep strictly what changes or use ... if possible? No, replace_file_content needs context)
    // Re-implement CSV download here or in utils, for now inline to save time as it was in original
    const handleDownloadCSV = () => {
        if (!products.length) return toast.info("No hay datos cargados para exportar.");

        const headers = ['Nombre', 'Precio Compra (USD)', 'Envío (USD)', 'Tax USA (USD)', 'Aduanas (RD$)', 'Envío Local (RD$)', 'Precio Venta (RD$)', 'Estado', 'Fecha'];
        const csvRows = [headers.join(',')];

        products.forEach(item => {
            const row = [
                `"${item.name.replace(/"/g, '""')}"`,
                item.buy_price,
                item.shipping_cost,
                item.origin_tax || 0,
                item.tax_cost,
                item.local_shipping_cost || 0,
                item.sale_price || 0,
                item.status,
                item.created_at ? new Date(item.created_at).toLocaleDateString() : ''
            ];
            csvRows.push(row.join(','));
        });

        const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inventario_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
    };

    return (
        <div className="max-w-md mx-auto p-4 mb-24 cursor-default min-h-[75vh]">

            <div className="flex justify-between items-center gap-2 mb-4">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Package size={20} className="text-slate-500" />
                    Inventario
                </h2>
                <div className="flex items-center gap-1.5">
                    {statusFilter === 'SOLD' && (
                        <button
                            onClick={handleRegularizeZeroPriceSold}
                            disabled={isMassActing}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[11px] font-bold transition-colors disabled:opacity-50"
                            title="Asignar costo total a los vendidos sin precio"
                        >
                            <Wrench size={13} />
                            Regularizar RD$0
                        </button>
                    )}
                    <Link
                        href="/catalogo/conteo"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition-colors"
                        title="Abrir lista visual con fotos y variantes para compartir"
                    >
                        <ClipboardList size={13} />
                        Lista Compañero
                    </Link>
                </div>
            </div>

            <InventoryFilterBar
                searchTerm={searchTerm} setSearchTerm={setSearchTerm}
                statusFilter={statusFilter} setStatusFilter={setStatusFilter}
                sortOption={sortOption} setSortOption={setSortOption}
                onExport={handleDownloadCSV}
                loading={isFetching}
                // Advanced filters
                selectedPlatforms={selectedPlatforms}
                onPlatformsChange={setSelectedPlatforms}
                platformOptions={platformOptions}
                selectedAccounts={selectedAccounts}
                onAccountsChange={setSelectedAccounts}
                accountOptions={accountOptions}
                priceRange={priceRange}
                onPriceRangeChange={setPriceRange}
                // Selection
                onSelectAll={handleSelectAll}
                isAllSelected={selectedProductIds.length === products.length && products.length > 0}
                hasProducts={products.length > 0}
            />

            <div className="space-y-3">
                {isLoading && products.length === 0 ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map(i => <div key={i} className="h-24 bg-slate-50 rounded-xl animate-pulse"></div>)}
                    </div>
                ) : products.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                        <div className="w-24 h-24 mb-6 bg-slate-100 rounded-full flex items-center justify-center">
                            <Package size={48} className="text-slate-300" strokeWidth={1.5} />
                        </div>
                        <h3 className="text-lg font-bold text-slate-700 mb-2">
                            {searchTerm ? 'No se encontraron resultados' : 'Tu inventario está vacío'}
                        </h3>
                        <p className="text-sm text-slate-500 text-center max-w-[250px]">
                            {searchTerm 
                                ? 'Prueba buscando con otros términos o limpia los filtros actuales.' 
                                : 'Aún no tienes productos registrados. Ve a la calculadora para agregar tu primer producto.'}
                        </p>
                    </div>
                ) : (
                    products.map(product => (
                        <InventoryCard
                            key={product.id}
                            product={product}
                            onDelete={setDeletingId}
                            isSelected={selectedProductIds.includes(product.id)}
                            onSelect={handleSelectProduct}
                        />
                    ))
                )}
            </div>

            <Pagination
                currentPage={currentPage}
                totalItems={totalItems}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                loading={isFetching}
            />

            {/* Mass Actions Floating Toolbar */}
            {selectedProductIds.length > 0 && (
                <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl p-1.5 sm:p-2 flex items-center justify-between gap-1 sm:gap-2 border border-slate-700 animate-in slide-in-from-bottom-5 w-[96%] md:w-auto overflow-hidden">
                    <div className="px-1.5 sm:px-3 border-r border-slate-700 shrink-0 text-center">
                        <span className="text-sm font-bold">{selectedProductIds.length}</span>
                        <span className="text-[9px] sm:text-[10px] text-slate-400 block -mt-1 uppercase">Sel.</span>
                    </div>

                    <button
                        onClick={() => { handleMassGenerateSKU(selectedProductIds); setSelectedProductIds([]); }}
                        disabled={isMassActing}
                        className={`p-1.5 sm:p-2 rounded-xl transition-colors flex flex-col items-center gap-1 flex-1 md:min-w-[60px] ${isMassActing ? 'opacity-50 cursor-not-allowed text-slate-500' : 'hover:bg-slate-800 text-blue-400'}`}
                        title="Generar SKUs"
                    >
                        <span className="text-lg sm:text-xl leading-none">🪄</span>
                        <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">SKUs</span>
                    </button>

                    <div className="w-px h-6 sm:h-8 bg-slate-700 shrink-0"></div>

                    <button
                        onClick={() => { handleMassUpdateStatus(selectedProductIds, 'RECEIVED'); setSelectedProductIds([]); }}
                        disabled={isMassActing}
                        className={`p-1.5 sm:p-2 rounded-xl transition-colors flex flex-col items-center gap-1 flex-1 md:min-w-[60px] ${isMassActing ? 'opacity-50 cursor-not-allowed text-slate-500' : 'hover:bg-slate-800 text-emerald-400'}`}
                        title="Marcar Recibidos"
                    >
                        <span className="text-lg sm:text-xl leading-none">📦</span>
                        <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">Recib.</span>
                    </button>

                    <button
                        onClick={() => setIsMassSoldModalOpen(true)}
                        disabled={isMassActing}
                        className={`p-1.5 sm:p-2 rounded-xl transition-colors flex flex-col items-center gap-1 flex-1 md:min-w-[60px] ${isMassActing ? 'opacity-50 cursor-not-allowed text-slate-500' : 'hover:bg-slate-800 text-slate-300'}`}
                        title="Marcar Vendidos"
                    >
                        <span className="text-lg sm:text-xl leading-none">🤝</span>
                        <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">Ventas</span>
                    </button>

                    <div className="w-px h-6 sm:h-8 bg-slate-700 shrink-0"></div>

                    <button
                        onClick={() => setIsOrderModalOpen(true)}
                        disabled={isMassActing}
                        className={`p-1.5 sm:p-2 rounded-xl transition-colors flex flex-col items-center gap-1 flex-1 md:min-w-[60px] ${isMassActing ? 'opacity-50 cursor-not-allowed text-slate-500' : 'hover:bg-slate-800 text-indigo-400'}`}
                        title="Crear Pedido"
                    >
                        <span className="text-lg sm:text-xl leading-none">🛍️</span>
                        <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">Pedido</span>
                    </button>

                    <div className="w-px h-6 sm:h-8 bg-slate-700 shrink-0"></div>

                    <button
                        onClick={() => { setIsMassDeleting(true); setDeletingId('mass'); }}
                        className="p-1.5 sm:p-2 hover:bg-red-950/50 rounded-xl transition-colors text-red-400 flex flex-col items-center gap-1 flex-1 md:min-w-[60px]" title="Eliminar"
                    >
                        <Trash2 size={16} className="mb-0.5 sm:w-[18px] sm:h-[18px]" />
                        <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider">Borrar</span>
                    </button>

                    <button onClick={() => setSelectedProductIds([])} className="p-1 sm:p-2 shrink-0 text-slate-500 hover:text-white bg-slate-800 rounded-full hover:bg-slate-700 transition-colors ml-1">
                        <X size={14} className="sm:w-[16px] sm:h-[16px]" />
                    </button>
                </div>
            )}

            {/* Inlined Modal */}
            <DeleteModal
                isOpen={!!deletingId}
                onClose={() => { setDeletingId(null); setIsMassDeleting(false); }}
                onConfirm={executeDelete}
            />

            <MassSoldModal
                isOpen={isMassSoldModalOpen}
                count={selectedProductIds.length}
                onClose={() => setIsMassSoldModalOpen(false)}
                onConfirm={async (options) => {
                    await handleMassUpdateStatus(selectedProductIds, 'SOLD', options);
                    setSelectedProductIds([]);
                }}
            />

            <CreateOrderModal 
                isOpen={isOrderModalOpen} 
                onClose={() => setIsOrderModalOpen(false)} 
                selectedProductIds={selectedProductIds}
                onOrderCreated={() => {
                    setSelectedProductIds([]);
                    // Optional: refresh data by triggering a refetch in useProductList
                    window.location.reload(); // Simple reload for MVP to see the status change
                }}
            />
        </div>
    );
}

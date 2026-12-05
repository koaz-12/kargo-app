import { useState, useEffect, memo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getPublicUrl, getThumbnailUrl } from '../../../utils/imageUrl';
import { BarcodeScanner } from '../../../components/ui/BarcodeScanner';
import { Package, Trash2, Pencil, ScanBarcode, Plus, MapPin, Loader2, DollarSign, X, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../../../lib/supabaseClient';
import { InventoryItem, AdjustmentType } from '../types';
import { useRouter } from 'next/navigation';
import { useAdjustmentTypes } from '../../../hooks/useAdjustmentTypes';
import { useStorageLocations } from '../../../hooks/useStorageLocations';
import { getProductBreakEvenPriceDOP } from '../../../utils/productCost';

interface InventoryCardProps {
    product: InventoryItem;
    refreshList?: () => void;
    onDelete: (id: string) => void;

    // Mass Actions Props
    isSelected?: boolean;
    onSelect?: (id: string, selected: boolean) => void;
}

function StatusBadge({ status }: { status: string }) {
    const styles = {
        ORDERED: 'bg-blue-100 text-blue-700',
        RECEIVED: 'bg-amber-100 text-amber-700',
        SOLD: 'bg-emerald-100 text-emerald-700',
    };
    
    const labels = {
        ORDERED: 'COMPRADO',
        RECEIVED: 'RECIBIDO',
        SOLD: 'VENDIDO',
    };

    return <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${styles[status as keyof typeof styles] || 'bg-slate-100'}`}>{labels[status as keyof typeof labels] || status}</span>;
}

const InventoryCard = ({ product: initialProduct, refreshList, onDelete, isSelected, onSelect }: InventoryCardProps) => {
    const [p, setProduct] = useState(initialProduct);
    const queryClient = useQueryClient();

    // Sync state with props (Important for ensuring data persistence across re-fetches)
    useEffect(() => {
        setProduct(initialProduct);
    }, [initialProduct]);
    const [expanded, setExpanded] = useState(false);
    const [courierDiscount, setCourierDiscount] = useState(0);
    const [isDiscountApplied, setIsDiscountApplied] = useState(false); // New State
    const [isSaving, setIsSaving] = useState(false);
    const [isLoadingUser, setIsLoadingUser] = useState(false);

    const { types: adjTypes } = useAdjustmentTypes();
    const { data: storageLocations = [] } = useStorageLocations();
    const firstAdjType = adjTypes[0]?.key || 'CREDIT_CLAIM';

    // Quick Edit State
    const [editValues, setEditValues] = useState({
        salePrice: initialProduct.sale_price || 0,
        localShipping: initialProduct.local_shipping_cost || 0,
        taxCost: initialProduct.tax_cost || 0,
        trackingNumber: initialProduct.tracking_number || '',
        courierTracking: initialProduct.courier_tracking || '',
        sku: initialProduct.sku || '', // NEW
        storageLocationId: initialProduct.storage_location_id || '', // NEW: Storage location
        adjustments: initialProduct.financial_adjustments ? [...initialProduct.financial_adjustments] : []
    });
    const [scanTarget, setScanTarget] = useState<'STORE' | 'COURIER' | null>(null);

    // Sell Mode State
    const [isSellModalOpen, setIsSellModalOpen] = useState(false);
    const [sellPrice, setSellPrice] = useState<number>(initialProduct.sale_price || 0);
    const [sellShipping, setSellShipping] = useState<number>(initialProduct.local_shipping_cost || 0);

    const router = useRouter();

    // Profit Calc Helper
    const getEstProfit = () => {
        const usdCost = p.buy_price + p.shipping_cost + (p.origin_tax || 0);
        // Use EditValues for reactive updates
        const dopCost = (usdCost * (p.exchange_rate || 58)) + (editValues.taxCost || 0) + (editValues.localShipping || 0);

        let adjustmentsTotal = 0;
        if (editValues.adjustments) {
            adjustmentsTotal = editValues.adjustments.reduce((sum, adj) => {
                if (adj.type === 'CREDIT_CLAIM' || adj.type === 'REWARD_BACK' || adj.type === 'PRICE_PROTECTION' || adj.type === 'COUPON' || adj.type === 'PRICE_ADJUSTMENT') {
                    return sum + (adj.amount || 0);
                }
                return sum;
            }, 0);
        }

        const exchangeRate = p.exchange_rate || 58;
        // Convert USD Adjustments to DOP
        const adjustmentsTotalDOP = adjustmentsTotal * exchangeRate;

        const profit = (editValues.salePrice || 0) - dopCost + adjustmentsTotalDOP;
        return Math.round(profit);
    };

    const profit = getEstProfit();

    const toggleExpand = async () => {
        const willExpand = !expanded;
        setExpanded(willExpand);

        if (willExpand) {
            // Load Edit Values
            setEditValues({
                salePrice: p.sale_price || 0,
                localShipping: p.local_shipping_cost || 0,
                taxCost: p.tax_cost || 0,
                trackingNumber: p.tracking_number || '',
                courierTracking: p.courier_tracking || '',
                sku: p.sku || '', // NEW
                storageLocationId: p.storage_location_id || '', // NEW
                adjustments: p.financial_adjustments ? [...p.financial_adjustments] : []
            });

            setIsLoadingUser(true);
            try {
                // Load Preferences (Discount & Local Shipping)
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data } = await supabase.from('user_preferences')
                        .select('default_courier_discount, default_local_shipping')
                        .eq('user_id', user.id)
                        .single();

                    if (data) {
                        if (data.default_courier_discount) {
                            setCourierDiscount(Number(data.default_courier_discount));
                        }
                        // Auto-fill Local Shipping if 0
                        if (data.default_local_shipping && (p.local_shipping_cost === 0 || !p.local_shipping_cost)) {
                            setEditValues(prev => ({ ...prev, localShipping: Number(data.default_local_shipping) }));
                        }
                    }
                }
            } catch (error) {
                console.error("Error fetching user preferences:", error);
                toast.error("Error al cargar preferencias del usuario");
            } finally {
                setIsLoadingUser(false);
            }
        }
    };

    const handleQuickSave = async () => {
        // Auto-Status Logic based on rules
        let newStatus = 'ORDERED';
        const existingShippingCost = p.shipping_cost || 0;

        if (editValues.salePrice > 0) {
            newStatus = 'SOLD';
        } else if (existingShippingCost > 0 || editValues.localShipping > 0 || editValues.taxCost > 0) {
            newStatus = 'RECEIVED';
        } else {
            newStatus = 'ORDERED';
        }

        setIsSaving(true);
        try {
            // Check for duplicate SKU
            if (editValues.sku && editValues.sku !== p.sku) {
                const { data: existingSkus, error: skuError } = await supabase
                    .from('products')
                    .select('id, name')
                    .eq('sku', editValues.sku)
                    .neq('id', p.id)
                    .limit(1);

                if (skuError) console.error('Error checking SKU:', skuError);

                if (existingSkus && existingSkus.length > 0) {
                    const existingName = existingSkus[0].name;
                    if (existingName.trim().toLowerCase() !== p.name.trim().toLowerCase()) {
                        toast.error(`❌ El SKU "${editValues.sku}" ya pertenece a "${existingName}". Si es el mismo producto, usa el mismo nombre exacto.`);
                        return; // Stop saving
                    }
                }
            }

            // Prepare update payload
            const updatePayload: any = {
                sale_price: editValues.salePrice,
                local_shipping_cost: editValues.localShipping,
                tax_cost: editValues.taxCost,
                tracking_number: editValues.trackingNumber,
                courier_tracking: editValues.courierTracking,
                sku: editValues.sku, // NEW
                storage_location_id: editValues.storageLocationId || null, // NEW
                status: newStatus as any
            };

            // Set sold_at timestamp when marking as SOLD
            if (newStatus === 'SOLD' && p.status !== 'SOLD') {
                updatePayload.sold_at = new Date().toISOString();
                if (!editValues.salePrice || editValues.salePrice <= 0) {
                    const breakEven = getProductBreakEvenPriceDOP(p);
                    updatePayload.sale_price = breakEven;
                    setEditValues(prev => ({ ...prev, salePrice: breakEven }));
                }
            }

            // Update Product
            const { error: prodError } = await supabase
                .from('products')
                .update(updatePayload)
                .eq('id', p.id);

            if (prodError) throw prodError;

            // Update Adjustments
            await supabase.from('financial_adjustments').delete().eq('product_id', p.id);
            if (editValues.adjustments.length > 0) {
                const adjPayload = editValues.adjustments.map(a => ({
                    product_id: p.id,
                    type: a.type,
                    amount: a.amount || 0,
                    percentage: a.percentage || 0
                }));
                const { error: adjError } = await supabase.from('financial_adjustments').insert(adjPayload);
                if (adjError) throw adjError;
            }

            // Update Local State & Close
            const newAdjustments = editValues.adjustments.map(a => ({ ...a })); // Clone
            setProduct(prev => ({
                ...prev,
                sale_price: editValues.salePrice,
                local_shipping_cost: editValues.localShipping,
                tax_cost: editValues.taxCost,
                status: newStatus as any,
                financial_adjustments: newAdjustments,
                tracking_number: editValues.trackingNumber,
                courier_tracking: editValues.courierTracking,
                sku: editValues.sku, // NEW
                storage_location_id: editValues.storageLocationId || undefined // NEW
            }));
            setExpanded(false);
            if (refreshList) refreshList();

            // Invalidate React Query cache to update Dashboard Stats and other pages
            queryClient.invalidateQueries({ queryKey: ['products'] });
        } catch (error) {
            console.error(error);
            toast.error('Error al actualizar');
        } finally {
            setIsSaving(false);
        }
    };

    const modifyAdjustment = (action: 'ADD' | 'REMOVE' | 'UPDATE', payload?: any) => {
        if (action === 'ADD') {
            setEditValues(prev => ({
                ...prev,
                adjustments: [...prev.adjustments, { id: crypto.randomUUID(), type: payload.type, amount: 0, percentage: 0 }]
            }));
        } else if (action === 'REMOVE') {
            setEditValues(prev => ({
                ...prev,
                adjustments: prev.adjustments.filter(a => a.id !== payload.adjId)
            }));
        } else if (action === 'UPDATE') {
            setEditValues(prev => ({
                ...prev,
                adjustments: prev.adjustments.map(a => {
                    if (a.id !== payload.adjId) return a;
                    const updated = { ...a, [payload.field]: payload.value };

                    const buyPrice = p.buy_price || 0;
                    if (buyPrice > 0) {
                        if (payload.field === 'percentage') {
                            updated.amount = Number((buyPrice * (Number(payload.value) / 100)).toFixed(2));
                        } else if (payload.field === 'amount') {
                            updated.percentage = Number(((Number(payload.value) / buyPrice) * 100).toFixed(2));
                        }
                    }
                    return updated;
                })
            }));
        }
    };

    const handleSellSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const { error } = await supabase.from('products').update({
                status: 'SOLD',
                sale_price: sellPrice,
                local_shipping_cost: sellShipping,
                sold_at: new Date().toISOString()
            }).eq('id', p.id);

            if (error) throw error;

            setProduct(prev => ({
                ...prev,
                status: 'SOLD',
                sale_price: sellPrice,
                local_shipping_cost: sellShipping,
                sold_at: new Date().toISOString()
            }));
            
            toast.success('¡Producto vendido con éxito! 🎉');
            setIsSellModalOpen(false);
            if (refreshList) refreshList();
            queryClient.invalidateQueries({ queryKey: ['products'] });
        } catch (error) {
            console.error(error);
            toast.error('Error al registrar venta');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSuggestSku = () => {
        let finalSku = '';
        if (p.name) {
            const ignoreWords = ['DE', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'A', 'CON', 'EN', 'POR', 'PARA'];
            const words = p.name.trim().split(/\s+/).filter(w => w.length > 0 && !ignoreWords.includes(w.toUpperCase()));

            if (words.length >= 3) {
                const marca = words[0].substring(0, 4).toUpperCase();
                const variante = words[words.length - 1].substring(0, 4).toUpperCase();
                const middleWords = words.slice(1, words.length - 1);
                let modelo = '';
                if (middleWords.length === 1) {
                    modelo = middleWords[0].substring(0, 5).toUpperCase();
                } else {
                    modelo = middleWords.map(w => w[0]).join('').substring(0, 4).toUpperCase();
                }
                finalSku = `${marca}-${modelo}-${variante}`;
            } else if (words.length === 2) {
                const marca = words[0].substring(0, 4).toUpperCase();
                const modelo = words[1].substring(0, 5).toUpperCase();
                const randomNum = Math.random().toString(36).substring(2, 5).toUpperCase();
                finalSku = `${marca}-${modelo}-${randomNum}`;
            } else if (words.length === 1) {
                const marca = words[0].substring(0, 5).toUpperCase();
                const randomNum = Math.random().toString(36).substring(2, 6).toUpperCase();
                finalSku = `${marca}-${randomNum}`;
            }
        }
        if (!finalSku) {
            const randomNum = Math.random().toString(36).substring(2, 6).toUpperCase();
            finalSku = `PRD-${randomNum}`;
        }
        setEditValues(prev => ({ ...prev, sku: finalSku }));
    };

    return (
        <div className={`bg-white border text-slate-900 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgb(0,0,0,0.02)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all focus-within:ring-2 focus-within:ring-slate-400 ${expanded ? 'border-slate-300 ring-1 ring-slate-300 shadow-md' : 'border-slate-100'} ${isSelected ? 'border-indigo-400 ring-1 ring-indigo-400 bg-indigo-50/30' : ''}`}>
            <div className="flex bg-transparent relative">

                {/* Checkbox Area for Bulk Actions */}
                {onSelect && (
                    <div className="absolute top-0 bottom-0 left-0 w-10 flex items-center justify-center z-10" onClick={(e) => { e.stopPropagation(); onSelect(p.id, !isSelected); }}>
                        <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors cursor-pointer ${isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 hover:border-blue-400'}`}>
                            {isSelected && <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                        </div>
                    </div>
                )}

                {/* Main Card Content */}
                <div onClick={toggleExpand} className={`p-2.5 flex gap-3 flex-1 items-center cursor-pointer group ${onSelect ? 'ml-10' : ''}`}>
                    <div className="flex flex-col items-center gap-1 shrink-0">
                        <div className="w-12 h-12 bg-slate-50 rounded-xl overflow-hidden border border-slate-100 shadow-sm group-hover:shadow-md transition-shadow">
                            {p.image_url ? (
                                <img src={getThumbnailUrl(p.image_url)} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-300">
                                    <Package size={20} />
                                </div>
                            )}
                        </div>
                        <StatusBadge status={p.status} />
                    </div>

                    <div className="flex-1 min-w-0">
                        <p className={`font-semibold text-sm leading-tight line-clamp-2 break-words ${isSelected ? 'text-indigo-900' : 'text-slate-800'}`}>
                            {p.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {p.sku && (
                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold border uppercase tracking-wider ${isSelected ? 'bg-indigo-100 text-indigo-600 border-indigo-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                    🏷️ {p.sku}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${profit > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                            {profit > 0 ? '+' : ''}RD$ {profit.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                            Costo: RD$ {Math.round(((p.buy_price + p.shipping_cost + (p.origin_tax || 0)) * (p.exchange_rate || 58)) + (p.tax_cost || 0) + (p.local_shipping_cost || 0)).toLocaleString()}
                        </span>
                        {p.status === 'RECEIVED' && (
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setSellPrice(p.sale_price || 0);
                                    setSellShipping(p.local_shipping_cost || 0);
                                    setIsSellModalOpen(true);
                                }}
                                className="mt-1 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-[9px] font-bold px-2.5 py-1 rounded-lg shadow-sm shadow-emerald-200/50 transition-all flex items-center gap-1 active:scale-95"
                            >
                                <DollarSign size={10} strokeWidth={3} />
                                VENDER
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {expanded && (
                <div className="bg-slate-50 p-3 border-t border-slate-200 animate-in slide-in-from-top-2">
                    <div className="mb-3">
                        <div className="flex justify-between items-center mb-1">
                            <label className="text-[10px] uppercase font-bold text-slate-400 block">Pago Courier (RD$)</label>
                            {courierDiscount > 0 && (
                                <button
                                    onClick={() => {
                                        if (editValues.taxCost > 0 && !isDiscountApplied) {
                                            const discounted = editValues.taxCost * (1 - (courierDiscount / 100));
                                            setEditValues(prev => ({ ...prev, taxCost: Math.round(discounted) }));
                                            setIsDiscountApplied(true);
                                        }
                                    }}
                                    disabled={isDiscountApplied}
                                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold flex items-center gap-1 transition-colors ${isDiscountApplied
                                        ? 'bg-slate-100 text-slate-400 cursor-default'
                                        : 'bg-indigo-100 text-indigo-700 hover:bg-indigo-100'
                                        }`}
                                >
                                    <span className="text-[8px]">{isDiscountApplied ? '✓' : '⚡'}</span>
                                    {isDiscountApplied ? 'Aplicado' : `-${courierDiscount}%`}
                                </button>
                            )}
                        </div>
                        <div className="relative">
                            <span className="absolute left-2 top-2 text-slate-400 text-xs">$</span>
                            <input
                                type="number"
                                value={editValues.taxCost || ''}
                                onChange={(e) => {
                                    setEditValues(prev => ({ ...prev, taxCost: Number(e.target.value) }));
                                    setIsDiscountApplied(false);
                                }}
                                onBlur={() => {
                                    if (courierDiscount > 0 && editValues.taxCost > 0 && !isDiscountApplied) {
                                        const discounted = editValues.taxCost * (1 - (courierDiscount / 100));
                                        setEditValues(prev => ({ ...prev, taxCost: Math.round(discounted) }));
                                        setIsDiscountApplied(true);
                                    }
                                }}
                                className={`w-full pl-5 p-2 bg-orange-50 border rounded-lg font-bold text-slate-700 outline-none transition-all ${isDiscountApplied ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-orange-100 focus:border-orange-300'}`}
                                placeholder="0.00"
                            />
                        </div>
                    </div>

                    <div className="flex gap-3 items-end mb-3 flex-wrap">
                        <div className="flex-1 min-w-[100px]">
                            <label className="text-[10px] uppercase font-bold text-slate-400 mb-1 block">Precio Venta (RD$)</label>
                            <input
                                type="number"
                                value={editValues.salePrice || ''}
                                onChange={(e) => setEditValues(prev => ({ ...prev, salePrice: Number(e.target.value) }))}
                                className="w-full p-2 border border-slate-300 rounded-lg font-bold text-slate-800 outline-none focus:border-blue-500"
                            />
                        </div>
                        <div className="flex-1 min-w-[100px]">
                            <label className="text-[10px] uppercase font-bold text-slate-400 mb-1 block">Envío Local</label>
                            <input
                                type="number"
                                value={editValues.localShipping || ''}
                                onChange={(e) => setEditValues(prev => ({ ...prev, localShipping: Number(e.target.value) }))}
                                className="w-full p-2 border border-slate-300 rounded-lg font-bold text-slate-600 outline-none focus:border-blue-500"
                            />
                        </div>
                    </div>

                    {/* Storage Location Dropdown */}
                    <div className="mb-3">
                        <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">📍 Ubicación / Almacén</label>
                        <select
                            value={editValues.storageLocationId}
                            onChange={(e) => setEditValues(prev => ({ ...prev, storageLocationId: e.target.value }))}
                            className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 outline-none focus:border-indigo-400 transition-colors"
                        >
                            <option value="">-- Sin asignar --</option>
                            {storageLocations.map(loc => (
                                <option key={loc.id} value={loc.id}>{loc.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="mb-4">
                        <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">Logística / Rastreo (Opcional)</p>

                        {/* NEW: SKU Field in Quick Edit */}
                        <div className="flex gap-2 items-center mb-2">
                            <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-lg focus-within:border-blue-500 px-3 py-1.5 transition-colors relative">
                                <span className="text-slate-400 text-xs shrink-0 font-bold">SKU</span>
                                <input
                                    type="text"
                                    placeholder="Código interno..."
                                    value={editValues.sku || ''}
                                    onChange={(e) => setEditValues(prev => ({ ...prev, sku: e.target.value.toUpperCase() }))}
                                    className="w-full text-xs font-bold uppercase bg-transparent outline-none ml-2 text-slate-700 placeholder:text-slate-400 pr-6"
                                />
                            </div>
                            <button onClick={handleSuggestSku} title="Sugerir SKU" className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100 hover:bg-indigo-100 transition-colors">
                                <span className="text-xs">🪄</span>
                            </button>
                            <button onClick={() => setScanTarget('STORE')} className="w-8 h-8 rounded-lg bg-slate-50 text-slate-500 flex items-center justify-center shrink-0 border border-slate-200 hover:bg-slate-100 transition-colors" title="Escanear Código">
                                <ScanBarcode size={14} />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg focus-within:border-blue-500 px-3 py-1.5 transition-colors relative">
                                <span className="text-slate-400 text-xs shrink-0">📦</span>
                                <input
                                    type="text"
                                    placeholder="Tracking Tienda (TBA...)"
                                    value={editValues.trackingNumber || ''}
                                    onChange={(e) => setEditValues(prev => ({ ...prev, trackingNumber: e.target.value }))}
                                    className="w-full text-xs bg-transparent outline-none ml-2 text-slate-700 placeholder:text-slate-400 pr-6"
                                />
                                <button
                                    onClick={() => setScanTarget('STORE')}
                                    className="absolute right-2 text-slate-400 hover:text-blue-600 p-0.5 rounded"
                                    title="Escanear"
                                >
                                    <ScanBarcode size={14} />
                                </button>
                            </div>
                            <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg focus-within:border-blue-500 px-3 py-1.5 transition-colors relative">
                                <span className="text-slate-400 text-xs shrink-0">🚚</span>
                                <input
                                    type="text"
                                    placeholder="Tracking Courier (MIA...)"
                                    value={editValues.courierTracking || ''}
                                    onChange={(e) => setEditValues(prev => ({ ...prev, courierTracking: e.target.value }))}
                                    className="w-full text-xs bg-transparent outline-none ml-2 text-slate-700 placeholder:text-slate-400 pr-6"
                                />
                                <button
                                    onClick={() => setScanTarget('COURIER')}
                                    className="absolute right-2 text-slate-400 hover:text-blue-600 p-0.5 rounded"
                                    title="Escanear"
                                >
                                    <ScanBarcode size={14} />
                                </button>
                            </div>
                        </div>
                        {scanTarget && (
                            <BarcodeScanner
                                onScan={(code) => {
                                    if (scanTarget === 'STORE') {
                                        setEditValues(prev => ({ ...prev, trackingNumber: code }));
                                    } else if (scanTarget === 'COURIER') {
                                        setEditValues(prev => ({ ...prev, courierTracking: code }));
                                    }

                                    // Copy to clipboard
                                    navigator.clipboard.writeText(code).catch(() => { });

                                    setScanTarget(null);
                                }}
                                onClose={() => setScanTarget(null)}
                            />
                        )}
                    </div>

                    <div className="mb-4">
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-[10px] uppercase font-bold text-slate-400">Ajustes / Créditos</span>
                            <button onClick={() => modifyAdjustment('ADD', { type: firstAdjType })} className="text-[9px] bg-emerald-100 text-emerald-700 px-2 py-1 rounded font-bold hover:bg-emerald-200 flex items-center gap-1">
                                <Plus size={10} /> Agregar
                            </button>
                        </div>
                        <div className="space-y-2">
                            {editValues.adjustments.map((adj, idx) => (
                                <div key={idx} className="flex gap-0.5 items-center">
                                    <select
                                        className="flex-1 w-0 min-w-[40px] text-[10px] border border-slate-200 rounded px-0.5 py-1.5 bg-white text-slate-700 outline-none truncate"
                                        value={adj.type}
                                        onChange={(e) => modifyAdjustment('UPDATE', { adjId: adj.id, field: 'type', value: e.target.value })}
                                    >
                                        {adjTypes.map(t => (
                                            <option key={t.key} value={t.key}>{t.label}</option>
                                        ))}
                                    </select>
                                    <div className="relative w-10 shrink-0">
                                        <input type="number" placeholder="%" value={adj.percentage || ''}
                                            onChange={(e) => modifyAdjustment('UPDATE', { adjId: adj.id, field: 'percentage', value: e.target.value })}
                                            className="w-full px-0 py-1.5 text-xs text-center border border-slate-200 rounded outline-none bg-white p-0"
                                        />
                                        <span className="absolute right-0.5 top-1.5 text-[9px] text-slate-400 pointer-events-none">%</span>
                                    </div>
                                    <div className="flex-[1.5] w-0 min-w-[60px] flex items-center border border-slate-200 rounded px-1.5 py-1.5 bg-white focus-within:border-blue-500 transition-colors">
                                        <span className="text-[10px] text-slate-400 mr-0.5">$</span>
                                        <input
                                            type="number"
                                            placeholder="0.00"
                                            value={adj.amount || ''}
                                            onChange={(e) => modifyAdjustment('UPDATE', { adjId: adj.id, field: 'amount', value: e.target.value })}
                                            className="w-full text-xs outline-none font-medium bg-transparent p-0"
                                        />
                                    </div>
                                    <button onClick={() => modifyAdjustment('REMOVE', { adjId: adj.id })} className="text-slate-400 hover:text-red-500 p-1 bg-white border border-slate-100 rounded shrink-0"><Trash2 size={12} /></button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <button onClick={handleQuickSave} disabled={isSaving || isLoadingUser} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold text-sm shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed">
                        {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Package size={16} />} 
                        {isSaving ? 'Guardando...' : 'Confirmar Cambios'}
                    </button>

                    <div className="flex justify-between items-center mt-3 pt-3 border-t border-slate-200">
                        <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(p.id); }} className="text-red-500 text-xs font-bold flex items-center gap-1 hover:bg-red-50 px-2 py-1 rounded transition-colors"><Trash2 size={14} /> Eliminar</button>
                        <button type="button" onClick={() => router.push('/calculator?edit=' + p.id)} className="text-blue-600 text-xs font-bold flex items-center gap-1 hover:bg-blue-50 px-2 py-1 rounded transition-colors"><Pencil size={14} /> Editar Completo</button>
                    </div>
                </div>
            )}

            {/* Sell Modal */}
            {isSellModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={() => setIsSellModalOpen(false)}>
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
                        <div className="bg-emerald-500 p-4 text-white flex justify-between items-start">
                            <div>
                                <h3 className="font-black text-lg flex items-center gap-2">
                                    <DollarSign size={20} /> Registrar Venta
                                </h3>
                                <p className="text-emerald-100 text-xs mt-1 line-clamp-1">{p.name}</p>
                            </div>
                            <button onClick={() => setIsSellModalOpen(false)} className="text-emerald-100 hover:text-white transition-colors bg-black/10 p-1.5 rounded-full">
                                <X size={16} />
                            </button>
                        </div>
                        
                        <form onSubmit={handleSellSubmit} className="p-5">
                            <div className="space-y-4 mb-6">
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase block mb-1.5">Precio de Venta Final (RD$)</label>
                                    <input 
                                        type="number" 
                                        required
                                        value={sellPrice || ''}
                                        onChange={(e) => setSellPrice(Number(e.target.value))}
                                        className="w-full border-2 border-slate-200 focus:border-emerald-500 rounded-xl px-4 py-3 font-bold text-slate-800 text-lg outline-none transition-colors"
                                        placeholder="Ej. 1500"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase block mb-1.5 flex justify-between">
                                        <span>Costo de Envío (RD$)</span>
                                        <span className="text-slate-300 font-medium">Opcional</span>
                                    </label>
                                    <input 
                                        type="number" 
                                        value={sellShipping || ''}
                                        onChange={(e) => setSellShipping(Number(e.target.value))}
                                        className="w-full border-2 border-slate-200 focus:border-emerald-500 rounded-xl px-4 py-3 font-bold text-slate-800 outline-none transition-colors"
                                        placeholder="Costo de delivery..."
                                    />
                                </div>
                            </div>
                            
                            <button 
                                type="submit" 
                                disabled={isSaving || sellPrice <= 0}
                                className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 disabled:opacity-50 disabled:active:scale-100 text-white font-black py-4 rounded-xl shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-2"
                            >
                                {isSaving ? <Loader2 className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
                                Confirmar Venta
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default memo(InventoryCard, (prevProps, nextProps) => {
    return (
        prevProps.isSelected === nextProps.isSelected &&
        prevProps.product.id === nextProps.product.id &&
        prevProps.product.status === nextProps.product.status &&
        prevProps.product.updated_at === nextProps.product.updated_at
    );
});

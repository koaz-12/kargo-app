'use client';

import { useState } from 'react';
import { MarketplaceListing } from '../../types';
import { X, Save, Tags, Sparkles, Copy, ChevronDown, Check, Info, Loader2, Wand2 } from 'lucide-react';
import ImageUploader from '../products/ImageUploader';
import { toast } from 'sonner';
import ProductSelector from '../ui/ProductSelector';

interface MarketplaceFormModalProps {
    initialData?: MarketplaceListing;
    onClose: () => void;
    onSave: (data: Omit<MarketplaceListing, 'id' | 'user_id' | 'created_at'>) => Promise<void>;
}

export default function MarketplaceFormModal({ initialData, onClose, onSave }: MarketplaceFormModalProps) {
    const [title, setTitle] = useState(initialData?.title || '');
    const [description, setDescription] = useState(initialData?.description || '');
    const [price, setPrice] = useState<number>(initialData?.price || 0);
    const [tagsInput, setTagsInput] = useState(initialData?.tags?.join(' ') || '');
    const [imageUrls, setImageUrls] = useState<string[]>(initialData?.image_urls || []);
    const [skus, setSkus] = useState<string[]>(initialData?.skus || []);
    const [isSaving, setIsSaving] = useState(false);

    // AI State
    const [showAiSection, setShowAiSection] = useState(true);
    const [showManualPrompt, setShowManualPrompt] = useState(false);
    const [aiText, setAiText] = useState('');
    const [copiedPrompt, setCopiedPrompt] = useState(false);
    const [productName, setProductName] = useState(initialData?.title || '');
    const [isGeneratingAi, setIsGeneratingAi] = useState(false);

    const productPlaceholder = productName.trim() || "[ESCRIBE EL PRODUCTO AQUÍ] (Añade detalles si los tienes)";
    const aiPrompt = `Actúa como un Copywriter Experto en Ventas para Facebook Marketplace. 
Crea la publicación perfecta para vender este producto: ${productPlaceholder}.

Sigue estas reglas de SEO y conversión:
- Título atractivo con palabras clave reales.
- Descripción con beneficios claros, estructurada con viñetas (✅) y emojis llamativos.
- Incluye condiciones de entrega, estado del producto y llamado a la acción.

Usa EXACTAMENTE este formato estricto de respuesta (sin añadir nada más):
TITULO: [Título SEO]
PRECIO: [Solo el número]
DESCRIPCION: [Descripción persuasiva y estructurada]
ETIQUETAS: tag1, tag2, tag3 (hasta 20)`;

    const handleDirectAiGenerate = async () => {
        const queryName = productName.trim() || title.trim();
        if (!queryName) {
            return toast.error("Escribe el nombre del producto para generar con IA.");
        }

        setIsGeneratingAi(true);
        try {
            const res = await fetch('/api/ai/marketplace', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productName: queryName,
                    details: description.trim() || undefined,
                    price: price > 0 ? price : undefined,
                    mode: 'single'
                })
            });

            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.error || "Error al generar contenido con IA");
            }

            const { data } = json;
            if (data.title) setTitle(data.title);
            if (data.price) setPrice(Number(data.price));
            if (data.description) setDescription(data.description);
            if (data.tags && Array.isArray(data.tags)) {
                setTagsInput(data.tags.join(', '));
            }

            toast.success("¡Publicación generada con IA exitosamente! ✨");
        } catch (err: any) {
            console.error(err);
            toast.error(err.message || "Error al conectar con Gemini AI");
        } finally {
            setIsGeneratingAi(false);
        }
    };

    const handleCopyPrompt = async () => {
        await navigator.clipboard.writeText(aiPrompt);
        setCopiedPrompt(true);
        toast.success("Prompt copiado. Pégalo en Gemini.");
        setTimeout(() => setCopiedPrompt(false), 2000);
    };

    const handleParseAi = () => {
        if (!aiText.trim()) return toast.error("Pega el texto de Gemini primero");
        try {
            const titleMatch = aiText.match(/TITULO:\s*(.+)/i);
            const priceMatch = aiText.match(/PRECIO:\s*([\d,.]+)/i);
            const descMatch = aiText.match(/DESCRIPCION:\s*([\s\S]*?)(?:ETIQUETAS:|$)/i);
            const tagsMatch = aiText.match(/ETIQUETAS:\s*(.+)/i);

            if (titleMatch) setTitle(titleMatch[1].trim());
            if (priceMatch) setPrice(Number(priceMatch[1].replace(/,/g, '')));
            if (descMatch) setDescription(descMatch[1].trim());
            if (tagsMatch) setTagsInput(tagsMatch[1].trim());

            toast.success("¡Datos extraídos con éxito! 🪄");
            setAiText('');
        } catch(e) {
            toast.error("Error al leer el texto. Asegúrate de usar el formato correcto.");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        // Parse tags
        const tags = tagsInput
            .split(/[\s,]+/)
            .map(t => t.trim().replace(/^#/, ''))
            .filter(t => t.length > 0)
            .slice(0, 20); // Limit to 20 tags

        if (!title.trim()) return toast.error("El título es requerido");
        
        setIsSaving(true);
        try {
            await onSave({
                title: title.trim(),
                description: description.trim(),
                price,
                tags,
                image_urls: imageUrls,
                skus: skus.length > 0 ? skus : undefined,
                group_id: initialData?.group_id
            });
            onClose();
            toast.success("Plantilla guardada");
        } catch (error) {
            console.error(error);
            toast.error("Error al guardar la plantilla");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
                <div className="bg-blue-600 p-4 text-white flex justify-between items-center shrink-0">
                    <h3 className="font-black text-lg flex items-center gap-2">
                        {initialData ? 'Editar Plantilla' : 'Nueva Plantilla'}
                    </h3>
                    <button onClick={onClose} className="text-blue-100 hover:text-white transition-colors bg-black/10 p-1.5 rounded-full">
                        <X size={16} />
                    </button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-5 overflow-y-auto flex-1">
                    <div className="space-y-4">
                        {/* AI Assistant Section */}
                        <div className="bg-gradient-to-br from-indigo-50/90 via-purple-50/70 to-blue-50/50 rounded-2xl border border-indigo-100/80 p-3.5 shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <span className="flex items-center gap-2 text-indigo-900 font-black text-xs uppercase tracking-wider">
                                    <Sparkles size={16} className="text-indigo-600 animate-pulse" /> Asistente de IA (Gemini)
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowAiSection(!showAiSection)}
                                    className="text-[11px] text-indigo-600 font-bold hover:underline"
                                >
                                    {showAiSection ? 'Ocultar' : 'Mostrar'}
                                </button>
                            </div>

                            {showAiSection && (
                                <div className="space-y-2.5">
                                    <p className="text-xs text-slate-600 leading-relaxed">
                                        Escribe el nombre del producto o palabras clave para que la IA redacte título SEO, descripción vendedora y 20 etiquetas en 1 segundo:
                                    </p>

                                    <div className="flex gap-2">
                                        <input 
                                            type="text" 
                                            placeholder="Ej. Samsung S23 Ultra 256GB / Reloj Inteligente"
                                            value={productName}
                                            onChange={(e) => setProductName(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handleDirectAiGenerate();
                                                }
                                            }}
                                            className="flex-1 border border-indigo-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 bg-white font-medium shadow-sm"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleDirectAiGenerate}
                                            disabled={isGeneratingAi}
                                            className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 text-white font-black px-4 py-2 rounded-xl text-xs shadow-md shadow-indigo-200 transition-all flex items-center gap-1.5 shrink-0 active:scale-95"
                                        >
                                            {isGeneratingAi ? (
                                                <>
                                                    <Loader2 size={14} className="animate-spin" /> Generando...
                                                </>
                                            ) : (
                                                <>
                                                    <Wand2 size={14} /> Auto-Llenar
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    {/* Manual copy/paste fallback */}
                                    <div className="pt-1">
                                        <button
                                            type="button"
                                            onClick={() => setShowManualPrompt(!showManualPrompt)}
                                            className="text-[10px] text-indigo-500 hover:text-indigo-700 font-bold flex items-center gap-1"
                                        >
                                            <ChevronDown size={12} className={`transition-transform ${showManualPrompt ? 'rotate-180' : ''}`} />
                                            {showManualPrompt ? 'Ocultar modo manual' : '¿Prefieres copiar el prompt a mano?'}
                                        </button>

                                        {showManualPrompt && (
                                            <div className="mt-2 p-2.5 bg-white rounded-xl border border-indigo-100 space-y-2">
                                                <button 
                                                    type="button"
                                                    onClick={handleCopyPrompt}
                                                    className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2 text-xs font-bold flex justify-center items-center gap-2 hover:bg-slate-100 transition-colors"
                                                >
                                                    {copiedPrompt ? <Check size={14} /> : <Copy size={14} />} {copiedPrompt ? 'Copiado al portapapeles' : 'Copiar Prompt para Gemini'}
                                                </button>
                                                <textarea 
                                                    value={aiText}
                                                    onChange={(e) => setAiText(e.target.value)}
                                                    className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:border-indigo-400 h-20 resize-none bg-slate-50"
                                                    placeholder="Pega la respuesta aquí: TITULO: ...&#10;PRECIO: ...&#10;DESCRIPCION: ..."
                                                />
                                                <button 
                                                    type="button"
                                                    onClick={handleParseAi}
                                                    className="w-full bg-indigo-600 text-white rounded-lg p-2 text-xs font-bold flex justify-center items-center gap-2 hover:bg-indigo-700 transition-colors"
                                                >
                                                    <Sparkles size={14} /> Extraer Texto Pegado
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Images */}
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase block mb-2">Fotos del Producto</label>
                            <ImageUploader 
                                images={imageUrls} 
                                setImages={setImageUrls} 
                                productId={initialData?.id || 'marketplace_temp'} 
                            />
                        </div>

                        {/* Title & Price */}
                        <div className="grid grid-cols-3 gap-3">
                            <div className="col-span-2">
                                <label className="text-xs font-bold text-slate-500 uppercase block mb-1.5">Título</label>
                                <input 
                                    type="text" 
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-blue-500 transition-colors"
                                    placeholder="Ej. Reloj Inteligente Serie 8..."
                                    required
                                />
                            </div>
                            <div className="col-span-1">
                                <label className="text-xs font-bold text-slate-500 uppercase block mb-1.5">Precio (RD$)</label>
                                <input 
                                    type="number" 
                                    value={price || ''}
                                    onChange={(e) => setPrice(Number(e.target.value))}
                                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-blue-500 transition-colors"
                                    placeholder="0.00"
                                    required
                                />
                            </div>
                        </div>

                        {/* SKU Link */}
                        <div>
                            <label className="flex items-center gap-1 text-xs font-bold text-slate-500 uppercase mb-1.5">
                                Vincular Inventario (Opcional)
                                <div className="group relative">
                                    <Info size={14} className="text-slate-400 cursor-help" />
                                    <div className="hidden group-hover:block absolute bottom-full left-0 mb-1 w-48 bg-slate-800 text-white text-[10px] p-2 rounded-lg shadow-lg z-10 font-normal normal-case">
                                        Escribe el SKU o Nombre exacto del producto en Kargo para rastrear el stock.
                                    </div>
                                </div>
                            </label>
                            <ProductSelector 
                                values={skus} 
                                onChange={setSkus} 
                                disabled={isSaving}
                            />
                        </div>

                        {/* Description */}
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase block mb-1.5">Descripción para Facebook</label>
                            <textarea 
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 transition-colors h-32 resize-none"
                                placeholder="Condición: Nuevo&#10;Entrega disponible en..."
                            />
                        </div>

                        {/* Tags */}
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase block mb-1.5 flex items-center gap-1">
                                <Tags size={12} /> Etiquetas (Hasta 20)
                            </label>
                            <textarea 
                                value={tagsInput}
                                onChange={(e) => setTagsInput(e.target.value)}
                                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 transition-colors h-16 resize-none font-mono text-xs bg-slate-50"
                                placeholder="tecnologia, smartwatch, reloj, oferta..."
                            />
                            <p className="text-[10px] text-slate-400 mt-1">Separa las palabras con espacios o comas. Se añadirán los # automáticamente.</p>
                        </div>
                    </div>
                </form>

                <div className="p-4 border-t border-slate-100 bg-slate-50 shrink-0">
                    <button 
                        onClick={handleSubmit}
                        disabled={isSaving}
                        className="w-full bg-blue-600 hover:bg-blue-700 active:scale-95 disabled:opacity-50 text-white font-black py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                    >
                        <Save size={18} />
                        {isSaving ? 'Guardando...' : 'Guardar Plantilla'}
                    </button>
                </div>
            </div>
        </div>
    );
}

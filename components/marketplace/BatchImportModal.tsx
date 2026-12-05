import { useState } from 'react';
import { MarketplaceListing } from '../../types';
import { Sparkles, X, Copy, Check, Info, Loader2, Wand2, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import ImageUploader from '../products/ImageUploader';
import ProductSelector from '../ui/ProductSelector';
import { getPublicUrl } from '../../utils/imageUrl';

interface BatchImportModalProps {
    onClose: () => void;
    onSave: (listings: Omit<MarketplaceListing, 'id' | 'user_id' | 'created_at'>[]) => Promise<void>;
}

export default function BatchImportModal({ onClose, onSave }: BatchImportModalProps) {
    const [jsonText, setJsonText] = useState('');
    const [imageUrls, setImageUrls] = useState<string[]>([]);
    const [previewListings, setPreviewListings] = useState<any[]>([]);
    const [isSaving, setIsSaving] = useState(false);
    const [copiedPrompt, setCopiedPrompt] = useState(false);
    const [isGeneratingAi, setIsGeneratingAi] = useState(false);
    const [showManualPrompt, setShowManualPrompt] = useState(false);
    
    // New states for the workflow
    const [batchType, setBatchType] = useState<'variations' | 'different_products'>('variations');
    const [productName, setProductName] = useState('');
    const [productSkus, setProductSkus] = useState<string[]>([]);

    const productPlaceholder = productName.trim() || "[ESCRIBE TU PRODUCTO O LISTA AQUÍ]";
    
    const promptText = batchType === 'variations' 
        ? `Actúa como Copywriter Experto en Ventas para FB Marketplace. \nGenera 3 variaciones de plantillas de ventas (oferta, beneficios, directa) para este producto: ${productPlaceholder}.\n\nSigue estas reglas para cada variación:\n1. Título SEO atractivo.\n2. Descripción con viñetas (✅) beneficios y emojis.\n3. Llamado a la acción y estado del producto.\n4. Genera EXACTAMENTE 20 etiquetas (tags) optimizadas para búsqueda.\n\nDevuelve el resultado ESTRICTAMENTE en formato JSON, usando esta estructura exacta (un array de objetos):\n[\n  {\n    "title": "Smartwatch Serie 8 [Título Atractivo]",\n    "price": 1500,\n    "description": "🔥 ¡OFERTA!\\n\\n✅ Beneficio 1...\\n\\n💬 ¡Escríbeme!",\n    "tags": ["smartwatch", "reloj", "oferta", "tecnologia", "barato", ...] // ¡Asegura 20 tags!\n  }\n]\nNO añadas texto adicional fuera del JSON.`
        : `Actúa como Copywriter Experto en Ventas para FB Marketplace. \nGenera una plantilla de venta independiente y optimizada para CADA UNO de los siguientes productos:\n${productPlaceholder}\n\nSigue estas reglas para cada producto:\n1. Título SEO atractivo.\n2. Descripción con viñetas (✅) beneficios y emojis.\n3. Llamado a la acción y estado del producto.\n4. Genera EXACTAMENTE 20 etiquetas (tags) optimizadas para búsqueda.\n\nDevuelve el resultado ESTRICTAMENTE en formato JSON, usando esta estructura exacta (un array de objetos, uno por producto):\n[\n  {\n    "title": "Nombre del Producto 1 [Título Atractivo]",\n    "price": 1500,\n    "description": "🔥 ¡OFERTA!\\n\\n✅ Beneficio 1...\\n\\n💬 ¡Escríbeme!",\n    "tags": ["producto1", "oferta", "tecnologia", "barato", ...] // ¡Asegura 20 tags!\n  }\n]\nNO añadas texto adicional fuera del JSON.`;

    const handleDirectAiBatchGenerate = async () => {
        if (!productName.trim()) {
            return toast.error(batchType === 'variations' ? "Escribe el nombre del producto primero." : "Escribe los nombres de los productos.");
        }

        setIsGeneratingAi(true);
        try {
            const res = await fetch('/api/ai/marketplace', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productName: productName.trim(),
                    mode: batchType === 'variations' ? 'variations' : 'batch'
                })
            });

            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.error || "Error al generar contenido con Gemini AI");
            }

            const parsed = json.data;
            if (!Array.isArray(parsed)) throw new Error("La respuesta no tiene formato de lista");

            const listingsWithImages = parsed.map((p: any) => ({
                ...p,
                image_urls: [] 
            }));
            setPreviewListings(listingsWithImages);
            toast.success(`¡${parsed.length} plantillas generadas automáticamente! ✨`);
        } catch (err: any) {
            console.error(err);
            toast.error(err.message || "Error al conectar con Gemini AI");
        } finally {
            setIsGeneratingAi(false);
        }
    };

    const handleCopyPrompt = async () => {
        await navigator.clipboard.writeText(promptText);
        setCopiedPrompt(true);
        toast.success("Prompt copiado. Pégalo en Gemini.");
        setTimeout(() => setCopiedPrompt(false), 2000);
    };

    const handleParseJson = () => {
        if (!jsonText.trim()) return toast.error("Pega el texto de Gemini primero");
        
        try {
            const textToParse = jsonText.replace(/```json\n?/, '').replace(/```/, '').trim();
            const parsed = JSON.parse(textToParse);
            if (!Array.isArray(parsed)) throw new Error("Debe ser un array");
            
            // Add a temporary local state for individual images
            const listingsWithImages = parsed.map(p => ({
                ...p,
                image_urls: [] 
            }));
            setPreviewListings(listingsWithImages);
            toast.success(`${parsed.length} plantillas encontradas`);
        } catch (error) {
            console.error(error);
            toast.error("El formato de Gemini no es un JSON válido");
        }
    };

    const updateListingImage = (index: number, newUrls: string[]) => {
        const updated = [...previewListings];
        updated[index].image_urls = newUrls;
        setPreviewListings(updated);
    };

    const handleSaveAll = async () => {
        if (previewListings.length === 0) return;
        setIsSaving(true);
        try {
            // Generate a shared UUID if it's variations mode
            const sharedGroupId = batchType === 'variations' ? crypto.randomUUID() : undefined;

            const finalData = previewListings.map(listing => {
                const hasIndividualImages = listing.image_urls && listing.image_urls.length > 0;
                const finalUrls = hasIndividualImages ? listing.image_urls : imageUrls;

                return {
                    title: listing.title,
                    description: listing.description,
                    price: Number(listing.price) || 0,
                    tags: (listing.tags || []).slice(0, 20),
                    image_urls: finalUrls,
                    group_id: sharedGroupId,
                    skus: productSkus.length > 0 ? productSkus : undefined
                };
            });

            await onSave(finalData);
            onClose();
            toast.success(`¡${finalData.length} plantillas guardadas!`);
        } catch (error) {
            console.error(error);
            toast.error("Error al guardar las plantillas");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
                <div className="bg-indigo-600 p-4 text-white flex justify-between items-center shrink-0">
                    <div>
                        <h3 className="font-black text-lg flex items-center gap-2">
                            <Sparkles size={20} /> Importación Masiva (IA)
                        </h3>
                        <p className="text-indigo-200 text-xs mt-1">Genera múltiples plantillas a la vez</p>
                    </div>
                    <button onClick={onClose} className="text-indigo-100 hover:text-white transition-colors bg-black/10 p-1.5 rounded-full">
                        <X size={16} />
                    </button>
                </div>
                
                <div className="p-5 overflow-y-auto flex-1 space-y-5">
                    {/* Modo de Importación */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <h4 className="font-bold text-slate-800 text-sm mb-3">¿Qué deseas crear?</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setBatchType('variations')}
                                className={`text-left p-3 rounded-xl border-2 transition-all ${batchType === 'variations' ? 'border-indigo-500 bg-indigo-50' : 'border-transparent bg-white shadow-sm hover:border-slate-200'}`}
                            >
                                <p className={`font-bold text-sm ${batchType === 'variations' ? 'text-indigo-700' : 'text-slate-700'}`}>Variantes del Mismo Producto</p>
                                <p className="text-xs text-slate-500 mt-1">Crea 3 opciones de texto (oferta, directo, beneficios) para 1 solo producto. Se agruparán en pestañas.</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => setBatchType('different_products')}
                                className={`text-left p-3 rounded-xl border-2 transition-all ${batchType === 'different_products' ? 'border-indigo-500 bg-indigo-50' : 'border-transparent bg-white shadow-sm hover:border-slate-200'}`}
                            >
                                <p className={`font-bold text-sm ${batchType === 'different_products' ? 'text-indigo-700' : 'text-slate-700'}`}>Diferentes Productos</p>
                                <p className="text-xs text-slate-500 mt-1">Crea 1 plantilla individual para cada producto de una lista. Se guardarán como tarjetas separadas.</p>
                            </button>
                        </div>
                    </div>

                    {/* Datos del Producto */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    {batchType === 'variations' ? 'Nombre del Producto' : 'Lista de Productos'}
                                </label>
                                <input 
                                    type="text" 
                                    placeholder={batchType === 'variations' ? "Ej. iPhone 13 Pro Max" : "Ej. Audífonos, Reloj y Cable"}
                                    value={productName}
                                    onChange={(e) => setProductName(e.target.value)}
                                    className="w-full border border-slate-300 rounded-lg p-2.5 text-xs outline-none focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                                    Vincular con Inventario (Opcional)
                                    <div className="group relative">
                                        <Info size={14} className="text-slate-400 cursor-help" />
                                        <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-48 bg-slate-800 text-white text-[10px] p-2 rounded-lg shadow-lg z-10 text-center">
                                            Escribe el SKU o Nombre exacto del producto en Kargo para rastrear el stock.
                                        </div>
                                    </div>
                                </label>
                                <ProductSelector
                                    values={productSkus}
                                    onChange={setProductSkus}
                                    disabled={batchType === 'different_products'}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Direct AI Generation Box */}
                    <div className="bg-gradient-to-br from-indigo-50/90 via-purple-50/70 to-blue-50/50 border border-indigo-100/90 rounded-2xl p-4 shadow-sm">
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="font-black text-indigo-900 text-sm flex items-center gap-2">
                                <Sparkles size={18} className="text-indigo-600 animate-pulse" /> Generación Automática con Gemini
                            </h4>
                            <span className="text-[10px] font-extrabold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">1 Clic</span>
                        </div>
                        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                            {batchType === 'variations'
                                ? 'Genera 3 variaciones persuasivas (oferta, beneficios, directa) optimizadas para SEO y con 20 etiquetas automáticamente.'
                                : 'Genera fichas completas independientes para cada producto de tu lista.'}
                        </p>
                        
                        <button 
                            type="button"
                            onClick={handleDirectAiBatchGenerate}
                            disabled={isGeneratingAi}
                            className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 text-white font-black py-3.5 px-4 rounded-xl text-xs shadow-md shadow-indigo-200 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                        >
                            {isGeneratingAi ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" /> Generando con Inteligencia Artificial...
                                </>
                            ) : (
                                <>
                                    <Wand2 size={16} />
                                    {batchType === 'variations' ? '✨ Generar 3 Variantes con IA' : '✨ Generar Plantillas con IA'}
                                </>
                            )}
                        </button>

                        {/* Collapsible Manual Mode */}
                        <div className="mt-3 pt-2 border-t border-indigo-100/50">
                            <button
                                type="button"
                                onClick={() => setShowManualPrompt(!showManualPrompt)}
                                className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1"
                            >
                                <ChevronDown size={12} className={`transition-transform ${showManualPrompt ? 'rotate-180' : ''}`} />
                                {showManualPrompt ? 'Ocultar modo manual' : '¿Prefieres copiar el prompt y pegar JSON a mano?'}
                            </button>

                            {showManualPrompt && (
                                <div className="mt-3 space-y-3 p-3 bg-white rounded-xl border border-indigo-100 animate-in fade-in">
                                    <div>
                                        <p className="text-xs text-slate-500 mb-2">1. Copia el prompt y pégalo en Gemini:</p>
                                        <button 
                                            type="button"
                                            onClick={handleCopyPrompt}
                                            className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 text-xs font-bold flex justify-center items-center gap-2 hover:bg-slate-100 transition-colors"
                                        >
                                            {copiedPrompt ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />} 
                                            {copiedPrompt ? 'Copiado al portapapeles' : 'Copiar "Mega Prompt"'}
                                        </button>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 mb-2">2. Pega la respuesta JSON aquí:</p>
                                        <textarea
                                            value={jsonText}
                                            onChange={(e) => setJsonText(e.target.value)}
                                            placeholder='[ { "title": "...", "price": 1500, "description": "...", "tags": [...] } ]'
                                            className="w-full h-24 border border-slate-300 rounded-lg p-2.5 text-xs font-mono outline-none focus:border-indigo-500 mb-2 bg-slate-50"
                                        />
                                        <button 
                                            type="button"
                                            onClick={handleParseJson}
                                            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-4 rounded-lg text-xs transition-colors flex items-center justify-center gap-2"
                                        >
                                            <Sparkles size={14} /> Procesar Datos Pegados
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Shared Images Upload */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <h4 className="font-bold text-slate-800 text-sm mb-2 flex items-center gap-2">
                            <span className="bg-indigo-100 text-indigo-700 w-5 h-5 flex items-center justify-center rounded-full text-xs">📷</span> 
                            Imágenes de las Publicaciones
                        </h4>
                        <p className="text-xs text-slate-500 mb-3">Sube las fotos que se asignarán a estas publicaciones.</p>
                        <ImageUploader
                            images={imageUrls}
                            setImages={setImageUrls}
                            productId="marketplace_batch"
                        />
                    </div>

                    {/* Step 4: Preview & Save */}
                    {previewListings.length > 0 && (
                        <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 animate-in fade-in">
                            <h4 className="font-bold text-indigo-900 text-sm mb-3">
                                4. Vista Previa ({previewListings.length} Plantillas Listas)
                            </h4>
                            <div className="space-y-3 max-h-60 overflow-y-auto pr-2 mb-4">
                                {previewListings.map((listing, i) => (
                                    <div key={i} className="bg-white border border-slate-200 p-3 rounded-lg flex gap-3 shadow-sm">
                                        <div className="w-16 h-16 shrink-0 bg-slate-100 rounded-lg flex items-center justify-center overflow-hidden border border-slate-200 relative group cursor-pointer">
                                            {listing.image_urls && listing.image_urls.length > 0 ? (
                                                <img src={getPublicUrl(listing.image_urls[0])} alt="Miniatura personalizada" className="w-full h-full object-cover" />
                                            ) : imageUrls.length > 0 ? (
                                                <img src={getPublicUrl(imageUrls[0])} alt="Miniatura" className="w-full h-full object-cover" />
                                            ) : (
                                                <span className="text-[10px] text-slate-400">Sin img</span>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold text-sm text-slate-800 truncate">{listing.title}</p>
                                            <p className="text-emerald-600 text-xs font-bold mb-1">RD$ {listing.price}</p>
                                            <p className="text-[10px] text-slate-500 truncate">{listing.tags?.length} etiquetas • {(listing.description || '').substring(0, 30)}...</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <button 
                                type="button"
                                onClick={handleSaveAll}
                                disabled={isSaving}
                                className="w-full bg-indigo-600 text-white font-bold py-3 px-4 rounded-xl shadow hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {isSaving ? 'Guardando...' : `Guardar ${previewListings.length} Plantillas`}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

import { MarketplaceListing } from '../../types';
import { Copy, Trash2, Edit, Download, Check, CopyPlus, Package, AlertCircle, ExternalLink, Images, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useProducts } from '../../hooks/useProducts';
import { getPublicUrl } from '../../utils/imageUrl';

interface MarketplaceCardProps {
    listings: MarketplaceListing[]; // Array of variations
    onEdit: (listing: MarketplaceListing) => void;
    onDelete: (id: string) => void;
    onDuplicate?: (listing: MarketplaceListing) => void;
}

export default function MarketplaceCard({ listings, onEdit, onDelete, onDuplicate }: MarketplaceCardProps) {
    const [activeTabIndex, setActiveTabIndex] = useState(0);
    // Safety check in case a listing is deleted and index is out of bounds
    const activeListing = listings[activeTabIndex] || listings[0];
    
    // Active image index inside the current listing
    const [activeImageIndex, setActiveImageIndex] = useState(0);

    // Copy states
    const [copiedTitle, setCopiedTitle] = useState(false);
    const [copiedPrice, setCopiedPrice] = useState(false);
    const [copiedDesc, setCopiedDesc] = useState(false);
    const [copiedTags, setCopiedTags] = useState(false);
    const [isDownloadingAll, setIsDownloadingAll] = useState(false);

    // Reset image index when switching variants
    useEffect(() => {
        setActiveImageIndex(0);
    }, [activeTabIndex, activeListing?.id]);

    // Fetch products to check stock based on SKUs array (or legacy sku)
    const { data: allProducts } = useProducts();
    const [stockCount, setStockCount] = useState<number | null>(null);

    useEffect(() => {
        if (activeListing && allProducts) {
            const skusList = activeListing.skus && activeListing.skus.length > 0 
                ? activeListing.skus 
                : ((activeListing as any).sku ? [(activeListing as any).sku] : []);

            if (skusList.length > 0) {
                let minStock = Infinity;
                for (const s of skusList) {
                    const inStock = allProducts.filter(p => 
                        (p.sku === s || p.name === s) && p.status === 'RECEIVED'
                    ).length;
                    if (inStock < minStock) {
                        minStock = inStock;
                    }
                }
                setStockCount(minStock === Infinity ? 0 : minStock);
            } else {
                setStockCount(null);
            }
        } else {
            setStockCount(null);
        }
    }, [activeListing?.skus, (activeListing as any)?.sku, allProducts]);

    const copyText = async (text: string, setter: (val: boolean) => void, msg: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setter(true);
            toast.success(msg);
            setTimeout(() => setter(false), 2000);
        } catch (err) {
            toast.error("No se pudo copiar al portapapeles");
        }
    };

    const handleDownloadImage = async (url: string, index = 0) => {
        if (!activeListing || !url) return;
        try {
            const publicUrl = getPublicUrl(url);
            const response = await fetch(publicUrl);
            const blob = await response.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            const cleanTitle = activeListing.title.replace(/[^\w\s-]/gi, '').trim().replace(/\s+/g, '_') || 'producto';
            a.download = `fb_market_${cleanTitle}_${index + 1}.jpg`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
            toast.success(`Imagen ${index + 1} descargada`);
        } catch (error) {
            console.error(error);
            toast.error("No se pudo descargar la imagen");
        }
    };

    const handleDownloadAllImages = async () => {
        const images = activeListing?.image_urls || [];
        if (images.length === 0) return;
        
        setIsDownloadingAll(true);
        toast.info(`Descargando ${images.length} imágenes...`);
        try {
            for (let i = 0; i < images.length; i++) {
                await handleDownloadImage(images[i], i);
                await new Promise(r => setTimeout(r, 400));
            }
        } finally {
            setIsDownloadingAll(false);
        }
    };

    if (!activeListing) return null;

    const images = activeListing.image_urls || [];
    const currentImageUrl = images[activeImageIndex] || images[0];

    // Clean tags for Facebook Marketplace (comma separated without #)
    const fbCleanTags = (activeListing.tags || [])
        .map(t => t.trim().replace(/^#/, ''))
        .filter(Boolean)
        .join(', ');

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col mb-4 transition-all hover:shadow-md">
            {/* Tabs for Multiple Variations */}
            {listings.length > 1 && (
                <div className="flex overflow-x-auto bg-slate-50 border-b border-slate-200 scrollbar-hide p-1.5 gap-1.5">
                    {listings.map((l, idx) => (
                        <button
                            key={l.id}
                            onClick={() => setActiveTabIndex(idx)}
                            className={`px-3.5 py-1.5 text-xs font-bold whitespace-nowrap rounded-xl transition-all ${
                                activeTabIndex === idx 
                                ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80 scale-[1.02]' 
                                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-700 border border-transparent'
                            }`}
                        >
                            Variante {idx + 1}
                        </button>
                    ))}
                </div>
            )}

            {/* Image Gallery Section */}
            {images.length > 0 && (
                <div className="bg-slate-100/70 border-b border-slate-100 flex flex-col">
                    {/* Main Image View */}
                    <div className="relative h-56 group flex items-center justify-center p-3">
                        <img 
                            src={getPublicUrl(currentImageUrl)} 
                            alt={activeListing.title} 
                            className="max-w-full max-h-full object-contain rounded-xl shadow-sm bg-white" 
                        />
                        
                        {/* Prev / Next buttons if multiple images */}
                        {images.length > 1 && (
                            <>
                                <button
                                    onClick={() => setActiveImageIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1))}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/70 text-white p-1.5 rounded-full transition-all opacity-80 group-hover:opacity-100"
                                    title="Imagen anterior"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <button
                                    onClick={() => setActiveImageIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0))}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/70 text-white p-1.5 rounded-full transition-all opacity-80 group-hover:opacity-100"
                                    title="Siguiente imagen"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </>
                        )}

                        {/* Top Badge: Image Counter */}
                        {images.length > 1 && (
                            <span className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {activeImageIndex + 1} / {images.length}
                            </span>
                        )}

                        {/* Bottom Actions */}
                        <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                            {images.length > 1 && (
                                <button 
                                    onClick={handleDownloadAllImages}
                                    disabled={isDownloadingAll}
                                    className="bg-white/95 backdrop-blur-sm text-slate-700 hover:text-indigo-600 px-2.5 py-1.5 rounded-xl shadow text-[11px] font-bold flex items-center gap-1.5 hover:bg-indigo-50 transition-colors"
                                    title="Descargar todas las fotos"
                                >
                                    <Images size={14} />
                                    <span>{isDownloadingAll ? 'Descargando...' : 'Todas'}</span>
                                </button>
                            )}
                            <button 
                                onClick={() => handleDownloadImage(currentImageUrl, activeImageIndex)}
                                className="bg-white/95 backdrop-blur-sm text-slate-700 hover:text-blue-600 p-2 rounded-xl shadow hover:bg-blue-50 transition-colors"
                                title="Descargar esta imagen"
                            >
                                <Download size={15} />
                            </button>
                        </div>
                    </div>

                    {/* Thumbnail strip */}
                    {images.length > 1 && (
                        <div className="flex gap-2 p-2 px-3 overflow-x-auto bg-slate-50 border-t border-slate-200/50 scrollbar-hide">
                            {images.map((img, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => setActiveImageIndex(idx)}
                                    className={`relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                                        activeImageIndex === idx 
                                        ? 'border-indigo-600 ring-2 ring-indigo-500/20 scale-105' 
                                        : 'border-slate-200 opacity-60 hover:opacity-100'
                                    }`}
                                >
                                    <img 
                                        src={getPublicUrl(img)} 
                                        alt="" 
                                        className="w-full h-full object-cover" 
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <div className="p-4">
                {/* Stock Indicator & Quick FB Link */}
                <div className="flex items-center justify-between gap-2 mb-3">
                    {stockCount !== null ? (
                        <div className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${stockCount > 0 ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                            {stockCount > 0 ? <Package size={14} /> : <AlertCircle size={14} />}
                            {stockCount > 0 ? `${stockCount} disponible(s)` : 'Agotado (Pausar en FB)'}
                        </div>
                    ) : (
                        <span />
                    )}

                    <a
                        href="https://www.facebook.com/marketplace/create/item"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100/80 px-2.5 py-1 rounded-lg border border-blue-200/60 transition-colors"
                        title="Abrir formulario de publicación en Facebook Marketplace"
                    >
                        <ExternalLink size={12} />
                        Publicar en FB
                    </a>
                </div>

                <div className="flex justify-between items-start mb-2 gap-2">
                    <div className="flex-1">
                        <div className="flex items-center gap-2">
                            <h3 className="font-black text-slate-800 text-base leading-tight">{activeListing.title}</h3>
                            <button 
                                onClick={() => copyText(activeListing.title, setCopiedTitle, "Título copiado")} 
                                className="p-1.5 bg-slate-50 text-slate-400 hover:text-indigo-600 rounded-lg border border-slate-200 transition-colors shadow-sm shrink-0"
                                title="Copiar Título"
                            >
                                {copiedTitle ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                            </button>
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                            <p className="text-emerald-600 font-black text-lg">RD$ {activeListing.price.toLocaleString()}</p>
                            <button 
                                onClick={() => copyText(activeListing.price.toString(), setCopiedPrice, "Precio copiado")} 
                                className="p-1.5 bg-slate-50 text-slate-400 hover:text-indigo-600 rounded-lg border border-slate-200 transition-colors shadow-sm shrink-0"
                                title="Copiar Precio"
                            >
                                {copiedPrice ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                            </button>
                        </div>
                    </div>
                    
                    <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className="flex gap-1">
                            {onDuplicate && (
                                <button 
                                    onClick={() => onDuplicate(activeListing)} 
                                    title="Duplicar como variante" 
                                    className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                >
                                    <CopyPlus size={15} />
                                </button>
                            )}
                            <button 
                                onClick={() => onEdit(activeListing)} 
                                title="Editar plantilla" 
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                                <Edit size={15} />
                            </button>
                            <button 
                                onClick={() => onDelete(activeListing.id)} 
                                title="Eliminar plantilla" 
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                                <Trash2 size={15} />
                            </button>
                        </div>
                    </div>
                </div>
                
                {/* Description with Copy */}
                <div className="mt-3 relative group">
                    <div className="flex items-center justify-between mb-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Descripción</p>
                        <button 
                            onClick={() => copyText(activeListing.description, setCopiedDesc, "Descripción copiada")}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
                            title="Copiar Descripción"
                        >
                            {copiedDesc ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                            {copiedDesc ? 'Copiada' : 'Copiar'}
                        </button>
                    </div>
                    <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80 text-xs text-slate-600 whitespace-pre-wrap max-h-36 overflow-y-auto leading-relaxed">
                        {activeListing.description || "Sin descripción..."}
                    </div>
                </div>

                {/* Tags with Copy */}
                <div className="mt-3">
                    <div className="flex items-center justify-between mb-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Etiquetas {activeListing.tags?.length ? `(${activeListing.tags.length})` : ''}
                        </p>
                        {(activeListing.tags && activeListing.tags.length > 0) && (
                            <button 
                                onClick={() => copyText(fbCleanTags, setCopiedTags, "Etiquetas copiadas para FB (separadas por comas)")}
                                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
                                title="Copiar etiquetas limpias para FB Marketplace"
                            >
                                {copiedTags ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                {copiedTags ? 'Copiadas' : 'Copiar p/ FB'}
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {(activeListing.tags && activeListing.tags.length > 0) ? (
                            activeListing.tags.map((tag, i) => (
                                <span key={i} className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-medium border border-indigo-100/60">
                                    {tag.startsWith('#') ? tag : `#${tag}`}
                                </span>
                            ))
                        ) : (
                            <span className="text-[11px] text-slate-400 italic">Sin etiquetas</span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

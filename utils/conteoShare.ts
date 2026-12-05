export interface ConteoExtraItem {
    name: string;
    variant: string;
    qty: number;
}

export interface ConteoReportPayload {
    who?: string;
    counts: Record<string, number>; // key -> qty
    extras?: ConteoExtraItem[];
    ts?: string;
}

export function getConteoItemKey(name: string, variant?: string | null): string {
    return `${(name || 'Sin nombre').trim().toLowerCase()}__${(variant || '').trim().toLowerCase()}`;
}

export function encodeConteoPayload(payload: ConteoReportPayload): string {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeConteoPayload(encoded: string): ConteoReportPayload | null {
    try {
        const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
        const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
        const binary = atob(base64 + pad);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        const json = new TextDecoder().decode(bytes);
        const parsed = JSON.parse(json) as ConteoReportPayload;
        if (!parsed || typeof parsed !== 'object' || !parsed.counts) return null;
        return parsed;
    } catch {
        return null;
    }
}

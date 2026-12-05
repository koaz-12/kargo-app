-- ====================================================================
-- Amazon Price Tracker (Watchlist + Price History)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.amazon_watchlist (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    asin TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    image_url TEXT,
    current_price NUMERIC,
    previous_price NUMERIC,
    target_price NUMERIC,
    lowest_price NUMERIC,
    highest_price NUMERIC,
    currency TEXT NOT NULL DEFAULT 'USD',
    notes TEXT,
    last_checked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.amazon_watchlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage workspace amazon_watchlist" ON public.amazon_watchlist
    FOR ALL USING (
        workspace_id IN (
            SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
        )
    );

CREATE OR REPLACE FUNCTION set_amazon_watchlist_workspace()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.workspace_id IS NULL THEN
        SELECT workspace_id INTO NEW.workspace_id
        FROM public.workspace_members
        WHERE user_id = auth.uid()
        LIMIT 1;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_set_amazon_watchlist_workspace
    BEFORE INSERT ON public.amazon_watchlist
    FOR EACH ROW
    EXECUTE FUNCTION set_amazon_watchlist_workspace();

-- Price history per tracked item
CREATE TABLE IF NOT EXISTS public.amazon_price_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    watchlist_id UUID NOT NULL REFERENCES public.amazon_watchlist(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    price NUMERIC NOT NULL,
    source TEXT NOT NULL DEFAULT 'SCRAPE' CHECK (source IN ('SCRAPE', 'MANUAL')),
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.amazon_price_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage workspace amazon_price_history" ON public.amazon_price_history
    FOR ALL USING (
        workspace_id IN (
            SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
        )
    );

CREATE OR REPLACE FUNCTION set_amazon_price_history_workspace()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.workspace_id IS NULL THEN
        SELECT workspace_id INTO NEW.workspace_id
        FROM public.workspace_members
        WHERE user_id = auth.uid()
        LIMIT 1;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_set_amazon_price_history_workspace
    BEFORE INSERT ON public.amazon_price_history
    FOR EACH ROW
    EXECUTE FUNCTION set_amazon_price_history_workspace();

CREATE INDEX IF NOT EXISTS idx_amazon_watchlist_workspace ON public.amazon_watchlist(workspace_id);
CREATE INDEX IF NOT EXISTS idx_amazon_price_history_watchlist ON public.amazon_price_history(watchlist_id, recorded_at DESC);

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'Tidak tercatat';

UPDATE public.orders
SET payment_status = 'Dibayar'
WHERE payment_status = 'Dibayar (simulasi)';

DROP POLICY IF EXISTS orders_insert_buyer ON public.orders;
CREATE POLICY orders_insert_buyer ON public.orders
    FOR INSERT TO authenticated
    WITH CHECK (
        buyer_user_id = (SELECT auth.uid())
        AND status = 'Menunggu pembayaran'
        AND payment_status = 'Belum dibayar'
        AND EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = (SELECT auth.uid()) AND role = 'buyer'
        )
    );

CREATE OR REPLACE FUNCTION public.transition_order_status(p_order_id TEXT, p_next_status TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_role TEXT;
    v_order public.orders%ROWTYPE;
    v_updated INTEGER;
BEGIN
    SELECT role INTO v_role
    FROM public.profiles
    WHERE id = v_user_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'Akun tidak berhak mengubah pesanan.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_order
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pesanan tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_role = 'buyer'
        AND p_next_status = 'Dibayar'
        AND v_order.buyer_user_id = v_user_id
        AND v_order.status = 'Menunggu pembayaran'
        AND v_order.payment_status = 'Belum dibayar' THEN
        UPDATE public.orders
        SET status = 'Menunggu konfirmasi', payment_status = 'Dibayar'
        WHERE id = p_order_id;
        RETURN TRUE;
    END IF;

    IF v_role = 'supplier'
        AND p_next_status = 'Dikonfirmasi'
        AND v_order.seller_user_id = v_user_id
        AND v_order.status = 'Menunggu konfirmasi'
        AND v_order.payment_status <> 'Belum dibayar' THEN
        UPDATE public.products
        SET stock = stock - v_order.quantity
        WHERE id = v_order.product_id
            AND stock >= v_order.quantity;
        GET DIAGNOSTICS v_updated = ROW_COUNT;

        IF v_updated = 0 THEN
            RAISE EXCEPTION 'Stok sudah tidak mencukupi untuk mengonfirmasi pesanan ini.' USING ERRCODE = '23514';
        END IF;

        UPDATE public.orders SET status = p_next_status WHERE id = p_order_id;
        RETURN TRUE;
    END IF;

    IF v_role = 'buyer'
        AND p_next_status = 'Selesai'
        AND v_order.buyer_user_id = v_user_id
        AND v_order.status = 'Dikonfirmasi'
        AND v_order.payment_status <> 'Belum dibayar' THEN
        UPDATE public.orders SET status = p_next_status WHERE id = p_order_id;
        RETURN TRUE;
    END IF;

    RAISE EXCEPTION 'Status pesanan berubah, bukan milik akun ini, atau transisi tidak diizinkan.'
        USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.transition_order_status(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_order_status(TEXT, TEXT) TO authenticated;

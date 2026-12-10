ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('buyer', 'supplier', 'admin'));

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role = 'admin'
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE POLICY profiles_select_admin ON public.profiles
    FOR SELECT TO authenticated
    USING (public.is_admin());

CREATE POLICY orders_select_admin ON public.orders
    FOR SELECT TO authenticated
    USING (public.is_admin());

CREATE POLICY products_select_admin ON public.products
    FOR SELECT TO authenticated
    USING (public.is_admin());

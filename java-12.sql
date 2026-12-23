-- Run after njoftimet.sql. Keep the Java 10 signature and Java 11 notification.
CREATE OR REPLACE FUNCTION public.prano_kerkesen(
    p_kerkesa_id BIGINT,
    p_shofer_id TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
AS $function$
DECLARE
    v_kerkesa public.kerkesat%ROWTYPE;
BEGIN
    -- Serialize decisions on this ride and keep the driver's role stable.
    SELECT k.* INTO v_kerkesa
    FROM public.kerkesat k
    JOIN public.udhetimet u ON u.id = k.udhetim_id
    JOIN public.profilet p ON p.github_id = u.shofer_id
    WHERE k.id = p_kerkesa_id
      AND u.shofer_id = p_shofer_id
      AND p.roli = 'shofer'
    FOR NO KEY UPDATE OF u, k
    FOR SHARE OF p;

    IF NOT FOUND THEN
        RETURN 'nuk_lejohet';
    END IF;
    IF v_kerkesa.statusi = 'pranuar' THEN
        RETURN 'tashme_pranuar';
    END IF;
    IF v_kerkesa.statusi IS DISTINCT FROM 'ne_pritje' THEN
        RETURN 'status_i_pavlefshem';
    END IF;

    UPDATE public.udhetimet
    SET vende = vende - 1
    WHERE id = v_kerkesa.udhetim_id
      AND shofer_id = p_shofer_id
      AND vende > 0;

    IF NOT FOUND THEN
        RETURN 'nuk_ka_vende';
    END IF;

    UPDATE public.kerkesat
    SET statusi = 'pranuar'
    WHERE id = p_kerkesa_id AND statusi = 'ne_pritje';
    IF NOT FOUND THEN
        -- Abort the statement so the seat decrement rolls back too.
        RAISE EXCEPTION 'Kerkesa nuk u perditesua';
    END IF;

    INSERT INTO public.njoftimet (kerkesa_id, marresi_id, lloji)
    VALUES (p_kerkesa_id, v_kerkesa.udhetar_id, 'kerkesa_pranuar')
    ON CONFLICT (kerkesa_id, lloji) DO NOTHING;

    RETURN 'pranuar';
END;
$function$;

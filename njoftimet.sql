
CREATE TABLE IF NOT EXISTS public.njoftimet (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kerkesa_id BIGINT NOT NULL,
    marresi_id TEXT NOT NULL,
    lloji TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ NULL,

    CONSTRAINT fk_njoftimet_kerkesa
        FOREIGN KEY (kerkesa_id)
        REFERENCES public.kerkesat(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_njoftimet_kerkesa_lloji
        UNIQUE (kerkesa_id, lloji),

    CONSTRAINT chk_njoftimet_lloji
        CHECK (lloji IN ('kerkesa_pranuar'))
);


CREATE OR REPLACE FUNCTION public.prano_kerkesen(
    p_kerkesa_id BIGINT,
    p_shofer_id TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
AS $function$
DECLARE
    v_udhetim_id TEXT;
    v_statusi TEXT;
    v_udhetar_id TEXT;
BEGIN
    SELECT k.udhetim_id, k.statusi, k.udhetar_id
    INTO v_udhetim_id, v_statusi, v_udhetar_id
    FROM kerkesat k
    JOIN udhetimet u ON u.id = k.udhetim_id
    WHERE k.id = p_kerkesa_id
      AND u.shofer_id = p_shofer_id
    FOR UPDATE OF k;

    IF NOT FOUND THEN
        RETURN 'nuk_lejohet';
    END IF;

    IF v_statusi = 'pranuar' THEN
        RETURN 'tashme_pranuar';
    END IF;

    IF v_statusi IS DISTINCT FROM 'ne_pritje' THEN
        RETURN 'status_i_pavlefshem';
    END IF;

    UPDATE udhetimet
    SET vende = vende - 1
    WHERE id = v_udhetim_id
      AND shofer_id = p_shofer_id
      AND vende > 0;

    IF NOT FOUND THEN
        RETURN 'nuk_ka_vende';
    END IF;

    UPDATE kerkesat
    SET statusi = 'pranuar'
    WHERE id = p_kerkesa_id;

    INSERT INTO public.njoftimet (
        kerkesa_id,
        marresi_id,
        lloji
    )
    VALUES (
        p_kerkesa_id,
        v_udhetar_id,
        'kerkesa_pranuar'
    )
    ON CONFLICT (kerkesa_id, lloji) DO NOTHING;

    RETURN 'pranuar';
END;
$function$;

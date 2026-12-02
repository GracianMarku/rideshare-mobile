
"use client";

import { useEffect, useRef, useState } from "react";

type Njoftimi = {
  id: string;
  kerkesa_id: string;
  udhetim_id: string;
  lloji: string;
  created_at: string;
  read_at: string | null;
};

type NjoftimetResponse = {
  njoftimet: Njoftimi[];
  numriPalexuar: number;
};

type DetajetKerkeses = {
  njoftimi_id: string;
  kerkesa_id: string;
  statusi: string;
  udhetim_id: string;
  nisja: string;
  destinacioni: string;
  ora: string;
  vende: number;
};

export default function Njoftimet() {
  const [njoftimet, setNjoftimet] = useState<Njoftimi[]>([]);
  const [numriPalexuar, setNumriPalexuar] = useState(0);
  const [hapur, setHapur] = useState(false);
  const [autentikuar, setAutentikuar] = useState(false);
  const [gabimi, setGabimi] = useState("");
  const [toast, setToast] = useState("");
  const [detajet, setDetajet] =
  useState<DetajetKerkeses | null>(null);

const [dukeHapur, setDukeHapur] = useState(false);
const [gabimiHapjes, setGabimiHapjes] = useState("");

const hapjeRef = useRef(false);

  const njoftimetEPare = useRef<Set<string>>(new Set());
  const ngarkimiFillestar = useRef(true);

  useEffect(() => {
    let aktiv = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();

    async function lexoNjoftimet() {
      try {
        const response = await fetch("/api/njoftimet", {
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 401) {
          if (aktiv) {
            setAutentikuar(false);
            setNjoftimet([]);
            setNumriPalexuar(0);
            setToast("");
            setHapur(false);
            setGabimi("");
            njoftimetEPare.current.clear();
            ngarkimiFillestar.current = true;
          }
          return;
        }

        if (!response.ok) {
          throw new Error("Nuk u lexuan njoftimet.");
        }

        const data: NjoftimetResponse = await response.json();

        if (!aktiv) return;

        const njoftimetEReja = data.njoftimet.filter(
          (njoftimi) =>
            !njoftimetEPare.current.has(njoftimi.id) &&
            njoftimi.read_at === null
        );

        if (
          !ngarkimiFillestar.current &&
          njoftimetEReja.length > 0
        ) {
          setToast(
            njoftimetEReja.length === 1
              ? "Shoferi e pranoi kerkesen tuaj."
              : `Keni ${njoftimetEReja.length} njoftime te reja.`
          );
        }

        data.njoftimet.forEach((njoftimi) => {
          njoftimetEPare.current.add(njoftimi.id);
        });

        ngarkimiFillestar.current = false;

        setNjoftimet(data.njoftimet);
        setNumriPalexuar(data.numriPalexuar);
        setAutentikuar(true);
        setGabimi("");
      } catch {
        if (aktiv) {
          setGabimi(
            "Njoftimet nuk u perditesuan. Po provohet perseri..."
          );
        }
      } finally {
        if (aktiv) {
          timer = setTimeout(lexoNjoftimet, 5000);
        }
      }
    }

    lexoNjoftimet();

    return () => {
      aktiv = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => {
      setToast("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [toast]);

  async function hapKerkesen(njoftimi: Njoftimi) {
  if (hapjeRef.current) return;

  hapjeRef.current = true;
  setDukeHapur(true);
  setGabimiHapjes("");

  try {
    const response = await fetch(
      `/api/njoftimet/${njoftimi.id}`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error("Nuk u hap kerkesa.");
    }

    const data: DetajetKerkeses = await response.json();

    if (data.kerkesa_id !== njoftimi.kerkesa_id) {
      throw new Error("Kerkesa nuk perputhet.");
    }

    setDetajet(data);

    if (njoftimi.read_at === null) {
      const readResponse = await fetch("/api/njoftimet", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          njoftimiId: njoftimi.id,
        }),
      });

      if (!readResponse.ok) {
        throw new Error(
          "Kerkesa u hap, por njoftimi nuk u shenua si i lexuar."
        );
      }
    }

  } catch (error) {
    setGabimiHapjes(
      error instanceof Error
        ? error.message
        : "Gabim ne server."
    );
  } finally {
    hapjeRef.current = false;
    setDukeHapur(false);
  }
}

  if (!autentikuar) return null;

  return (
    <section
      style={{
        padding: "16px",
        borderBottom: "1px solid #444",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <strong>RideShare</strong>

        <button
          type="button"
          className="action"
          onClick={() => setHapur(!hapur)}
          aria-expanded={hapur}
        >
          🔔 Njoftimet ({numriPalexuar})
        </button>
      </div>

      {gabimi && <p role="alert">{gabimi}</p>}

      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: "20px",
            right: "20px",
            background: "#166534",
            color: "white",
            padding: "16px",
            borderRadius: "8px",
            zIndex: 1000,
          }}
        >
          {toast}
        </div>
      )}

      {hapur && (
        <div style={{ marginTop: "16px" }}>
          <h2>Njoftimet</h2>

          {gabimiHapjes && (
  <p role="alert">{gabimiHapjes}</p>
)}

{detajet && (
  <div
    style={{
      border: "1px solid #64748b",
      borderRadius: "8px",
      padding: "16px",
      marginBottom: "16px",
    }}
  >
    <h3>Detajet e kerkeses #{detajet.kerkesa_id}</h3>

    <p>
      Udhetimi: {detajet.nisja} – {detajet.destinacioni}
    </p>

    <p>Ora: {detajet.ora}</p>

    <p>
      Statusi:{" "}
      <strong>
        {detajet.statusi === "pranuar"
          ? "U pranua"
          : "Ne pritje"}
      </strong>
    </p>

    <p>Vende te lira: {detajet.vende}</p>

            <button
            type="button"
            className="action"
            onClick={() => setDetajet(null)}
            >
            Kthehu te njoftimet
            </button>
        </div>
        )}

          {njoftimet.length === 0 && (
            <p>Nuk ka njoftime.</p>
          )}

          {!detajet && njoftimet.map((njoftimi) => (
            <div
              key={njoftimi.id}
              style={{
                border: "1px solid #555",
                borderRadius: "8px",
                padding: "16px",
                marginBottom: "12px",
              }}
            >
              <small>
                Njoftimi #{njoftimi.id} ·{" "}
                {njoftimi.read_at
                  ? "I lexuar"
                  : "I palexuar"}
              </small>

              <p>
                <strong>
                  Shoferi e pranoi kerkesen tuaj.
                </strong>
              </p>

              <p>Kerkesa #{njoftimi.kerkesa_id}</p>
              <p>Udhetimi: {njoftimi.udhetim_id}</p>

              <small>
                {new Date(
                  njoftimi.created_at
                ).toLocaleString("sq-AL")}
              </small>

              <div style={{ marginTop: "12px" }}>
                <button
                    type="button"
                    className="action"
                    disabled={dukeHapur}
                    onClick={() => hapKerkesen(njoftimi)}
                >
                    {dukeHapur
                    ? "Po hapet..."
                    : `Hap kerkesen #${njoftimi.kerkesa_id}`}
                </button>
                </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

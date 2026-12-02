
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSql } from "@/lib/db";

export async function GET() {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
        return NextResponse.json(
            { error: "Duhet te jeni te kycur." },
            { status: 401 }
        );
    }

    const userId = session.user.id;

    try {
        const sql = getSql();

        const njoftimet = await sql`
            SELECT
                n.id::text AS id,
                n.kerkesa_id::text AS kerkesa_id,
                n.lloji,
                n.created_at,
                n.read_at,
                k.udhetim_id
            FROM njoftimet n
            JOIN kerkesat k ON k.id = n.kerkesa_id
            WHERE n.marresi_id = ${userId}
            ORDER BY n.created_at DESC, n.id DESC
        `;

        const numriPalexuar = njoftimet.filter(
            njoftimi => njoftimi.read_at === null
        ).length;

        return NextResponse.json(
            {
                njoftimet,
                numriPalexuar
            },
            {
                headers: {
                    "Cache-Control": "private, no-store"
                }
            }
        );

    } catch {
        return NextResponse.json(
            { error: "Nuk u lexuan njoftimet." },
            { status: 500 }
        );
    }
}


export async function PATCH(request: Request) {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
        return NextResponse.json(
            { error: "Duhet te jeni te kycur." },
            { status: 401 }
        );
    }

    let body;

    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { error: "JSON i pavlefshem." },
            { status: 400 }
        );
    }

    const njoftimiId = body?.njoftimiId;

    if (
        typeof njoftimiId !== "string" ||
        !/^[1-9]\d{0,18}$/.test(njoftimiId) ||
        BigInt(njoftimiId) > BigInt("9223372036854775807")
    ) {
        return NextResponse.json(
            { error: "ID e njoftimit eshte e pavlefshme." },
            { status: 400 }
        );
    }

    try {
        const sql = getSql();

        const rows = await sql`
            UPDATE njoftimet
            SET read_at = COALESCE(read_at, NOW())
            WHERE id = ${njoftimiId}::bigint
              AND marresi_id = ${session.user.id}
            RETURNING id::text AS id, read_at
        `;

        if (rows.length === 0) {
            return NextResponse.json(
                { error: "Njoftimi nuk ekziston ose nuk keni leje." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            success: true,
            njoftimi: rows[0]
        });

    } catch {
        return NextResponse.json(
            { error: "Njoftimi nuk u shenua si i lexuar." },
            { status: 500 }
        );
    }
}


import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSql } from "@/lib/db";

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
        return NextResponse.json(
            { error: "Duhet te jeni te kycur." },
            { status: 401 }
        );
    }

    const { id } = await params;

    if (
        !/^[1-9]\d{0,18}$/.test(id) ||
        BigInt(id) > BigInt("9223372036854775807")
    ) {
        return NextResponse.json(
            { error: "ID e pavlefshme." },
            { status: 400 }
        );
    }

    try {
        const sql = getSql();

        const rows = await sql`
            SELECT
                n.id::text AS njoftimi_id,
                k.id::text AS kerkesa_id,
                k.statusi,
                u.id AS udhetim_id,
                u.nisja,
                u.destinacioni,
                u.ora,
                u.vende
            FROM njoftimet n
            JOIN kerkesat k ON k.id = n.kerkesa_id
            JOIN udhetimet u ON u.id = k.udhetim_id
            WHERE n.id = ${id}::bigint
              AND n.marresi_id = ${session.user.id}
              AND k.udhetar_id = ${session.user.id}
        `;

        if (rows.length === 0) {
            return NextResponse.json(
                { error: "Kerkesa nuk ekziston ose nuk keni leje." },
                { status: 404 }
            );
        }

        return NextResponse.json(rows[0], {
            headers: {
                "Cache-Control": "private, no-store"
            }
        });

    } catch {
        return NextResponse.json(
            { error: "Nuk u hap kerkesa." },
            { status: 500 }
        );
    }
}

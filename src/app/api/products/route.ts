import { listCatalogCategories, listCatalogProducts } from "@/lib/catalog";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;

    if (sp.get("categories") === "true") {
      return NextResponse.json({ categories: await listCatalogCategories() });
    }

    const q = sp.get("q");
    const category = sp.get("category");
    const limitParam = Number.parseInt(sp.get("limit") ?? "24", 10);
    const offsetParam = Number.parseInt(sp.get("offset") ?? "0", 10);

    const { items, total } = await listCatalogProducts({
      q,
      category,
      limit: Number.isFinite(limitParam) ? limitParam : 24,
      offset: Number.isFinite(offsetParam) ? offsetParam : 0,
    });

    return NextResponse.json({ products: items, total });
  } catch (err) {
    console.error("GET /api/products error:", err);
    return NextResponse.json(
      { error: "Impossibile caricare il catalogo prodotti." },
      { status: 500 }
    );
  }
}

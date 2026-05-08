import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const state = searchParams.get("state");
  const city = searchParams.get("city");

  if (!state || !city) {
    return NextResponse.json({ error: "Missing state or city" }, { status: 400 });
  }

  try {
    const encodedCity = encodeURIComponent(city);
    const url = `https://fablocator.com/api/places/${state}/${encodedCity}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FablocatorScraper/1.0)",
      },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json({ error: `Upstream error: ${res.status}` }, { status: res.status });
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

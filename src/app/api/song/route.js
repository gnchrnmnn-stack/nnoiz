const allowedHosts = new Set([
  "open.spotify.com",
  "youtube.com",
  "www.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "soundcloud.com",
  "www.soundcloud.com",
]);

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function searchItunes(term) {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", "10");

  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Дууны мэдээллийн сан түр ажиллахгүй байна.");
  const data = await response.json();
  return data.results || [];
}

function rankResults(results, term) {
  const searchTerm = normalize(term);
  return results
    .map((result, index) => {
      const trackName = normalize(result.trackName || "");
      const score = trackName === searchTerm
        ? 100
        : trackName.startsWith(searchTerm)
          ? 70
          : searchTerm.includes(trackName)
            ? 50
            : 0;
      return { result, index, score };
    })
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ result }) => result);
}

function toTrack(result) {
  return {
    title: result.trackName,
    artist: result.artistName,
    album: result.collectionName,
    genre: result.primaryGenreName,
    previewUrl: result.previewUrl || null,
    artwork: result.artworkUrl100?.replace("100x100bb", "600x600bb"),
  };
}

function getOembedUrl(songUrl) {
  const host = songUrl.hostname.toLowerCase();
  const endpoint = host.includes("youtube") || host === "youtu.be"
    ? "https://www.youtube.com/oembed"
    : host.includes("soundcloud")
      ? "https://soundcloud.com/oembed"
      : "https://open.spotify.com/oembed";
  const url = new URL(endpoint);
  url.searchParams.set("url", songUrl.toString());
  if (host.includes("youtube") || host === "youtu.be") {
    url.searchParams.set("format", "json");
  } else if (host.includes("soundcloud")) {
    url.searchParams.set("format", "json");
  }
  return url;
}

async function lookupLink(value) {
  let songUrl;
  try {
    songUrl = new URL(value);
  } catch {
    return null;
  }
  if (songUrl.protocol !== "https:" || !allowedHosts.has(songUrl.hostname.toLowerCase())) {
    throw new Error("Spotify, YouTube эсвэл SoundCloud-ийн HTTPS линк оруулна уу.");
  }

  const response = await fetch(getOembedUrl(songUrl), {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Энэ линкээс дууны мэдээлэл авч чадсангүй.");
  const metadata = await response.json();
  const linkedTitle = metadata.title?.trim();
  if (!linkedTitle) throw new Error("Линк дээр дууны нэр олдсонгүй.");

  const results = await searchItunes(linkedTitle);
  const exact = results.find((result) => normalize(result.trackName || "") === normalize(linkedTitle));
  if (exact) return toTrack(exact);

  const titleParts = linkedTitle.split(/\s+-\s+/);
  return {
    title: titleParts.length > 1 ? titleParts.slice(1).join(" - ").trim() : linkedTitle,
    artist: titleParts.length > 1 ? titleParts[0].trim() : "",
  };
}

export async function GET(request) {
  const query = new URL(request.url).searchParams.get("query")?.trim();
  if (!query || query.length > 250) {
    return Response.json({ error: "Дууны нэр эсвэл линкээ оруулна уу." }, { status: 400 });
  }

  try {
    const linkedTrack = await lookupLink(query);
    if (linkedTrack) return Response.json(linkedTrack);

    const results = rankResults(await searchItunes(query), query);
    if (!results.length) {
      return Response.json({ error: "Тохирох дуу олдсонгүй. Нэрийг нь шалгаад дахин хайна уу." }, { status: 404 });
    }
    return Response.json({ tracks: results.slice(0, 8).map(toTrack) });
  } catch (error) {
    return Response.json(
      { error: error.message || "Дууны мэдээлэл хайхад алдаа гарлаа." },
      { status: error.name === "TimeoutError" ? 504 : 502 },
    );
  }
}

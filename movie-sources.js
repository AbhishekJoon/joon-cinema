// Only full official uploads or documented India free/ads offers belong here.
const checkedAt = "2026-11-16";
const youtube = (
  title,
  year,
  language,
  publisher,
  youtubeId,
  runtime,
  embed = true,
) => ({
  id: `youtube-${youtubeId}`,
  title,
  year,
  language,
  runtime,
  image: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
  options: [
    {
      provider: "YouTube",
      type: "free",
      region: "IN",
      fullFilm: true,
      publisher,
      youtubeId,
      embed,
      url: `https://www.youtube.com/watch?v=${youtubeId}`,
      evidenceUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      checkedAt,
    },
  ],
});
export const movies = [
  youtube(
    "Phir Hera Pheri",
    2006,
    "Hindi",
    "Shemaroo Movies",
    "Us6pVG4NK8Q",
    "2h 29min",
  ),
  youtube(
    "Jaya Janaki Nayaka: Khoonkhar",
    2017,
    "Hindi dubbed",
    "Pen Movies",
    "1lFk1LSsI_c",
    "2h 4min",
    false,
  ),
  youtube(
    "Hera Pheri",
    1976,
    "Hindi",
    "Shemaroo Movies",
    "TBSjGjhFvnI",
    "Full feature",
  ),
  youtube(
    "Sprite Fright",
    2021,
    "English",
    "Blender Studio",
    "_cMxraX_5RE",
    "10min",
  ),
  youtube("Sintel", 2010, "English", "Blender", "eRsGyueVLvQ", "15min"),
  youtube(
    "Big Buck Bunny",
    2008,
    "No dialogue",
    "Blender",
    "aqz-KE-bpKQ",
    "11min",
  ),
  {
    id: "shubh-mangal-zyada-saavdhan-2020",
    title: "Shubh Mangal Zyada Saavdhan",
    year: 2020,
    language: "Hindi",
    runtime: "2h",
    options: [
      {
        provider: "Amazon MX Player",
        type: "ads",
        region: "IN",
        fullFilm: true,
        url: "https://www.justwatch.com/in/movie/shubh-mangal-zyada-saavdhan",
        linkKind: "listing",
        evidenceUrl:
          "https://www.justwatch.com/in/movie/shubh-mangal-zyada-saavdhan",
        checkedAt,
      },
    ],
  },
  {
    id: "sarfira-2024",
    title: "Sarfira",
    year: 2024,
    language: "Hindi",
    runtime: "2h 35min",
    options: [
      {
        provider: "JioHotstar",
        type: "ads",
        region: "IN",
        fullFilm: true,
        url: "https://www.hotstar.com/in/movies/sarfira/1271331643",
        linkKind: "provider",
        evidenceUrl:
          "https://www.justwatch.com/in/movie/untitled-soorarai-pottru-remake",
        checkedAt,
      },
    ],
  },
];
// Keep withdrawn titles as explanatory search notices, never as free movie cards.
export const unavailableMovies = [
  {
    title: "Koi... Mil Gaya",
    year: 2003,
    reason:
      "No confirmed free option in India. The previous starter listing is now subscription-only.",
    evidenceUrl: "https://www.justwatch.com/in/movie/koi-mil-gaya",
    checkedAt,
  },
];

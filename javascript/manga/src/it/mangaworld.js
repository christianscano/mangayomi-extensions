const mangayomiSources = [{
    "id": 28305267,
    "name": "MangaWorld",
    "lang": "it",
    "baseUrl": "https://www.mangaworld.me",
    "apiUrl": "",
    "iconUrl": "https://www.google.com/s2/favicons?sz=128&domain=https://www.mangaworld.me",
    "typeSource": "single",
    "isManga": true,
    "version": "0.1.0",
    "dateFormat": "",
    "dateFormatLocale": "",
    "pkgPath": "manga/src/it/mangaworld.js"
}];

const MONTHS = {
    gennaio: 0, febbraio: 1, marzo: 2, aprile: 3, maggio: 4, giugno: 5,
    luglio: 6, agosto: 7, settembre: 8, ottobre: 9, novembre: 10, dicembre: 11
};

class DefaultExtension extends MProvider {
    constructor() {
        super();
        this.client = new Client();
    }
    // Saved links may point to an old domain (.ac, .cx, ...): keep only the path.
    abs(url) {
        return this.source.baseUrl + url.replace(/^https?:\/\/[^/]+/, "");
    }
    parseStatus(status) {
        return {
            'In corso': 0,
            'Finito': 1,
            'In pausa': 2,
            'Droppato': 3,
            'Cancellato': 3
        }[(status || "").trim()] ?? 5;
    }
    // "16 Maggio 2026" -> epoch ms string
    parseDate(text) {
        const [d, m, y] = (text || "").trim().split(/\s+/);
        const month = MONTHS[(m || "").toLowerCase()];
        if (month === undefined) return null;
        return new Date(parseInt(y), month, parseInt(d)).valueOf().toString();
    }
    // Reads a <dl class="fact-list"> into { "Autore": "...", ... }
    facts(el) {
        const out = {};
        for (const row of el.select("dl.fact-list > div")) {
            const key = row.selectFirst("dt")?.text.replace(":", "").trim();
            if (key) out[key] = row.selectFirst("dd")?.text.trim() ?? "";
        }
        return out;
    }
    async parseMangaList(url) {
        const res = await this.client.get(url);
        const doc = new Document(res.body);
        const list = doc.select("article.archive-card").map(card => {
            const title = card.selectFirst("h3.card-title a");
            const f = this.facts(card);
            return {
                name: title.text.trim(),
                imageUrl: card.selectFirst("a.card-cover img")?.getSrc ?? "",
                link: this.abs(title.getHref),
                author: f["Autore"] ?? "",
                artist: f["Artista"] ?? "",
                status: this.parseStatus(card.selectFirst(".card-tags .status")?.text),
                description: card.selectFirst("p.archive-plot")?.text.trim() ?? "",
                genre: (f["Generi"] ?? "").split(",").map(g => g.trim()).filter(g => g),
            };
        });
        const hasNextPage = doc.selectFirst("nav.pager a[rel=next]") != null;
        return { list, hasNextPage };
    }
    async getPopular(page) {
        return await this.parseMangaList(`${this.source.baseUrl}/archive?sort=most_read&page=${page}`);
    }
    get supportsLatest() {
        return true;
    }
    async getLatestUpdates(page) {
        return await this.parseMangaList(`${this.source.baseUrl}/archive?sort=newest&page=${page}`);
    }
    async search(query, page, filters) {
        let url = `${this.source.baseUrl}/archive?keyword=${encodeURIComponent(query)}`;
        // Filters can arrive empty (seen mostly on Android).
        if (filters && filters.length >= 5) {
            const params = ["type", "genre", "status", "year"];
            params.forEach((param, i) => {
                for (const f of filters[i].state) {
                    if (f.state == true) url += `&${param}=${f.value}`;
                }
            });
            url += `&sort=${filters[4].values[filters[4].state].value}`;
        }
        return await this.parseMangaList(url + `&page=${page}`);
    }
    async getDetail(url) {
        const res = await this.client.get(this.abs(url));
        const doc = new Document(res.body);
        const f = this.facts(doc.selectFirst("div.manga-info"));

        // Chapters are listed newest first, inside volumes or as single chapters.
        const chapters = doc.select("div[data-chapters-list] li.ch-row a.ch").map(a => ({
            name: a.selectFirst(".ch-name").text.trim(),
            url: this.abs(a.getHref),
            dateUpload: this.parseDate(a.selectFirst(".ch-date")?.text),
        }));

        return {
            name: doc.selectFirst("h1.manga-title").text.trim(),
            imageUrl: doc.selectFirst("div.manga-cover img")?.getSrc ?? "",
            author: f["Autore"] ?? "",
            artist: f["Artista"] ?? "",
            status: this.parseStatus(f["Stato"]),
            description: doc.selectFirst("p.manga-plot")?.text.trim() ?? "",
            genre: doc.select("ul.hero-chips li a").map(a => a.text.trim()),
            chapters,
        };
    }
    async getPageList(url) {
        const res = await this.client.get(this.abs(url));
        const doc = new Document(res.body);
        return doc.select("img.reader-page").map(img => ({ url: img.getSrc }));
    }
    getFilterList() {
        const checkboxes = items => items.map(x => ({ type_name: 'CheckBox', name: x[0], value: x[1] }));
        const years = ['Sconosciuto'];
        for (let y = new Date().getFullYear(); y >= 1968; y--) years.push(String(y));
        return [
            {
                type_name: "GroupFilter",
                name: "Tipo",
                state: checkboxes([
                    ['Manga', 'manga'],
                    ['Manhua', 'manhua'],
                    ['Manhwa', 'manhwa'],
                    ['Oneshot', 'oneshot'],
                    ['Doujinshi', 'doujinshi'],
                    ['Thai', 'thai'],
                    ['Vietnamese', 'vietnamese']
                ])
            },
            {
                type_name: "GroupFilter",
                name: "Generi",
                state: checkboxes([
                    ['Adulti', 'adulti'],
                    ['Arti Marziali', 'arti-marziali'],
                    ['Avventura', 'avventura'],
                    ['Azione', 'azione'],
                    ['Commedia', 'commedia'],
                    ['Doujinshi', 'doujinshi'],
                    ['Drammatico', 'drammatico'],
                    ['Ecchi', 'ecchi'],
                    ['Fantasy', 'fantasy'],
                    ['Gender Bender', 'gender-bender'],
                    ['Harem', 'harem'],
                    ['Hentai', 'hentai'],
                    ['Horror', 'horror'],
                    ['Josei', 'josei'],
                    ['Lolicon', 'lolicon'],
                    ['Maturo', 'maturo'],
                    ['Mecha', 'mecha'],
                    ['Mistero', 'mistero'],
                    ['Psicologico', 'psicologico'],
                    ['Romantico', 'romantico'],
                    ['Sci-fi', 'sci-fi'],
                    ['Scolastico', 'scolastico'],
                    ['Seinen', 'seinen'],
                    ['Shotacon', 'shotacon'],
                    ['Shoujo', 'shoujo'],
                    ['Shoujo Ai', 'shoujo-ai'],
                    ['Shounen', 'shounen'],
                    ['Shounen Ai', 'shounen-ai'],
                    ['Slice of Life', 'slice-of-life'],
                    ['Smut', 'smut'],
                    ['Soprannaturale', 'soprannaturale'],
                    ['Sport', 'sport'],
                    ['Storico', 'storico'],
                    ['Tragico', 'tragico'],
                    ['Yaoi', 'yaoi'],
                    ['Yuri', 'yuri']
                ])
            },
            {
                type_name: "GroupFilter",
                name: "Stato",
                state: checkboxes([
                    ['In corso', 'ongoing'],
                    ['Finito', 'completed'],
                    ['Droppato', 'dropped'],
                    ['In pausa', 'paused'],
                    ['Cancellato', 'canceled']
                ])
            },
            {
                type_name: "GroupFilter",
                name: "Anno",
                state: checkboxes(years.map(y => [y, y]))
            },
            {
                type_name: "SelectFilter",
                type: "sort",
                name: "Ordina per",
                state: 0,
                values: [
                    ['Rilevanza', 'relevance'],
                    ['Più letti', 'most_read'],
                    ['Meno letti', 'less_read'],
                    ['Più votati', 'top_rated'],
                    ['Più recenti', 'newest'],
                    ['Meno recenti', 'oldest'],
                    ['A-Z', 'a-z'],
                    ['Z-A', 'z-a']
                ].map(x => ({ type_name: 'SelectOption', name: x[0], value: x[1] }))
            }
        ];
    }
    getSourcePreferences() {
        return [];
    }
}

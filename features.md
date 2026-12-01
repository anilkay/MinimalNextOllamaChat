# Özellikler — Minimal Next Ollama Chat

Bu doküman, repodaki kaynak kodu, README, API route'ları, ayarlar, Docker/CI dosyaları ve
mevcut çalışma ağacı (working tree) incelenerek hazırlandı. `package.json` sürümü `0.2.0`;
ancak bu dosya **v0.2.0 sonrası eklenen ve henüz commit edilmemiş** özellikleri de kapsar:
OpenRouter Decisions, Images sayfası, sohbetten görsel üretimi, `generate_image` aracı ve
Decide sayfasındaki görsel/Box desteği.

## Kısa özet

- Next.js App Router + React 19 + Tailwind CSS ile yazılmış, tek sayfalık uygulama kabuğu
  üzerinden çalışan çok sayfalı bir arayüz.
- Tarayıcı upstream API'lere doğrudan gitmez; tüm istekler Next.js route handler'ları
  üzerinden proxy'lenir. API anahtarları tarayıcıda `localStorage`'da tutulur ve her istekte
  uygulamanın kendi sunucusuna header ile iletilir.
- Sohbet, embeddings, görsel üretimi, karar modelleri (TypeSafe Jev / OpenRouter Decisions)
  ve MCP araçları aynı uygulama içinde.
- Koyu tema, gradient vurgular, responsive sidebar/header, Lucide ikonları ve React
  Toastify bildirimleri. React Compiler açık (`next.config.ts`).
- Kalıcı veritabanı yoktur: ayarlar ve bazı çalışma alanları `localStorage`'da, sohbet ise
  yalnızca bellekte tutulur. Sohbet JSON olarak dışa/içe aktarılabilir.
- Statik export desteklenmez; standalone Node sunucusu veya Docker image gerekir.

## Özellik matrisi

| Alan | Durum | Kısa açıklama |
| --- | --- | --- |
| Sohbet (tam yanıt) | Var | `/` sayfası, Chat Completions veya Responses |
| Sohbet (stream) | Var | `/chatstream`, SSE ile token token |
| Chat Completions | Var | `POST {baseUrl}/chat/completions` |
| Responses API | Var | `POST {baseUrl}/responses`, stateless |
| Görsel girişi (vision) | Var | Sohbette tek görsel eki; `image_url` / `input_image` |
| Markdown | Var | GFM; kod bloğu, tablo, liste, alıntı |
| Reasoning | Var | Off / Low / Medium / High + canlı reasoning görünümü |
| Seed | Var | Chat Completions'ta; Responses'ta gönderilmez |
| System prompt | Var | Chat'te `system`, Responses'ta `instructions` |
| MCP araçları | Var | HTTP server, tool listeleme, Run/Deny, auto-approve |
| Yerleşik görsel aracı | Var | `generate_image`; model kendi kararıyla çağırabilir |
| Sohbetten görsel üretimi | Var | `/image <prompt>` veya ✨ Image mode |
| Embeddings sayfası | Var | Toplu embedding, cosine similarity, matris, indirme |
| Görsel üretimi sayfası | Var | `/images`; prompt, size, quality, 1–4 görsel |
| TypeSafe kararları | Var | Jev; Choice / Noul / Score / Box |
| OpenRouter kararları | Var | Decision model listesi; Jev ve diğerleri |
| Karar görselleri | Var | TypeSafe assets / OpenRouter image parçaları |
| Sohbet export/import | Var | JSON; sohbet bellekte, dosyaya aktarılabilir |
| Kalıcı sohbet | Yok | Sayfa yenilenince sohbet temizlenir |
| RAG / vektör DB | Yok | Embeddings sayfası bağımsız bir araç |
| Görsel düzenleme (edit/img2img) | Yok | Sadece yeni görsel üretimi |
| MCP stdio | Yok | HTTP köprüsü gerekir (`mcp-proxy` vb.) |
| Uygulama içi kullanıcı/oturum | Yok | Tek kullanıcı/yerel kullanım varsayımı |

## Sayfalar

| Sayfa | Görev |
| --- | --- |
| `/` | Sohbet; yanıt tam olarak gelir (non-stream) |
| `/chatstream` | Sohbet; yanıt SSE ile stream edilir |
| `/embeddings` | Metin embedding'leri ve benzerlik analizi |
| `/images` | OpenAI uyumlu görsel üretimi |
| `/decide` | TypeSafe Jev veya OpenRouter decision modelleri |

Uygulama kabuğu `src/app/components/ChatApp.tsx` içinde URL'den hangi sayfanın
gösterileceğini belirler. Sohbet ve yüklenmiş MCP araçları sayfalar arasında korunur;
sayfa yenilenince sohbet bellekte olmadığı için kaybolur.

## 1. Sohbet

### Sağlayıcı ve istek biçimi

- Her bağlantı için **Chat Completions** veya **Responses** seçilebilir.
- Chat Completions: `POST {baseUrl}/chat/completions`.
- Responses: `POST {baseUrl}/responses`; istekler stateless'tir, `store: false` gönderilir.
- Mesaj geçmişi her istekte tam olarak gönderilir; sunucu tarafında oturum tutulmaz.
- Chat Completions'ta system prompt `system` mesajı; Responses'ta `instructions` olarak gider.
- Reasoning açıksa Chat Completions'ta `reasoning_effort`, Responses'ta `reasoning.effort`
  gönderilir. Reasoning açıkken `temperature` gönderilmez.
- Seed yalnızca Chat Completions'ta gönderilir; Responses API'de seed alanı yoktur.
- Temperature 0–2 aralığında bir slider ile ayarlanır (varsayılan `0.7`).

### Yanıt akışı

- `/chatstream` SSE akışını canlı gösterir; **Stop** butonu isteği iptal eder.
- `/` tam yanıtı bekler; aynı `completeChat` yolu kullanılır.
- 200 içinde gelen `{ error: ... }` gövdeleri ve akış ortasında gelen hatalar hata olarak
  gösterilir; boş yanıt veya ham JSON gösterilmez.
- JSON olmayan upstream yanıtları 502 ile anlaşılır bir hata mesajına çevrilir.
- Abort edilen sohbetlerde yarım kalan tool call'lar `denied` olarak işaretlenir.

### Model seçici

- Model listesi `GET {baseUrl}/models` üzerinden yüklenir.
- OpenAI biçimi `{ data: [{ id }] }`, TypeSafe biçimi `{ models: [{ name }] }` desteklenir.
- Arama büyük/küçük harf ve ayırıcılardan bağımsızdır; çok kelimeli aramada her kelime
  model kimliğinde aranır.
- Listede olmayan bir model kimliği yazılıp Enter'a basılarak manuel seçilebilir.
- Yenile butonu model listesini tekrar çeker; yarışan istekler iptal edilir.

### Sohbet özellikleri

- **Görsel girişi:** Bir mesaja bir görsel eklenebilir (PNG/JPEG vb., `accept="image/*"`).
  Görsel data URL olarak gönderilir; Chat Completions'ta `image_url`, Responses'ta
  `input_image` parçası olur. Modelin vision desteklemesi gerekir.
- **Reasoning görünümü:** Model `reasoning_content`, `reasoning`, `thinking` veya Responses
  reasoning özeti döndürürse ayrı, açılır-kapanır bir blokta gösterilir.
- **Markdown:** `react-markdown` + `remark-gfm`; başlık, liste, tablo, kod bloğu, bağlantı,
  alıntı ve yatay çizgi stilleri `globals.css` içinde tanımlıdır.
- **Kopyalama:** Asistan yanıtını panoya kopyalama.
- **Sohbet yönetimi:** Yeni sohbet, temizleme, JSON olarak kaydetme ve geri yükleme.
- **Mesaj eki:** Kullanıcı görselleri mesaj balonunda önizlenir; export/import ile korunur.
- **Görsel üretimi:** Aşağıdaki "Görsel üretimi" bölümüne bakın.

### Tool call döngüsü

- Model tool call isterse kartlarda gösterilir; **Run / Deny** ile onaylanır.
- Bir mesajda en fazla **10 tur** tool call yapılır. Son turda modele tool verilmez;
  metin yanıtı vermesi beklenir.
- Tool sonuçları bir sonraki modele `tool` mesajı (`tool_call_id`) olarak geri gönderilir.
- MCP araçları ve yerleşik `generate_image` aracı aynı döngüyü paylaşır.

## 2. Bağlantı ve model ayarları

### Base URL normalizasyonu

`normalizeBaseUrl` şunları yapar:

- Baştaki/sondaki boşlukları ve sondaki `/` karakterlerini temizler.
- Protokol yoksa ekler: yerel/özel host'lar için `http://`, diğerleri için `https://`.
- URL'de path yoksa `/v1` ekler; path varsa dokunmaz (ör. `.../v1beta/openai` korunur).
- Geçersiz URL'lerde boş string döner; proxy 400 ile "API base URL is not configured" verir.

Yerel kabul edilen host'lar: `localhost`, `127.x.x.x`, `0.0.0.0`, `[::1]`,
`host.docker.internal`, `10.x.x.x`, `192.168.x.x`, `172.16–31.x.x` ve `*.local`.

### API anahtarı

- Üç mod: `Auto`, `Authorization: Bearer`, `api-key`.
- `Auto`, `*.azure.com` ve `*.azure-api.net` host'larında `api-key`, diğerlerinde Bearer
  kullanır.
- Anahtar alanı göster/gizle düğmesine sahiptir.
- Anahtar tarayıcıda `localStorage`'da tutulur ve isteklerde uygulamanın kendi sunucusuna
  `x-api-key` header'ı ile gönderilir.

### Ayrı bağlantılar

| Bağlantı | Nerede kullanılır | Varsayılan |
| --- | --- | --- |
| Chat connection | Sohbet + Embeddings | `https://api.openai.com/v1` |
| Image connection | Images sayfası + sohbet görsel üretimi | Base URL boşsa chat bağlantısı |
| TypeSafe connection | Decide (TypeSafe provider) | `https://api.typesafe.ai/v1` |
| OpenRouter connection | Decide (OpenRouter provider) | `https://openrouter.ai/api/v1` (model listesi için) |

Image connection'da base URL boş bırakılırsa chat bağlantısı kullanılır. Embeddings şu an
chat bağlantısını kullanır; ayrı embedding sağlayıcısı yoktur.

### Ayarların kalıcılığı

Tüm ayarlar `minimalnextollamachat.config` anahtarında JSON olarak saklanır. Eski
`useThinking` boolean'ı `reasoningEffort: "medium"` değerine migrate edilir. Bozuk/quota
hataları sessizce yutulur; uygulama varsayılanlarla açılır.

## 3. Embeddings

- `/embeddings` sayfası, birden fazla metni **tek istekte** `POST {baseUrl}/embeddings`
  adresine gönderir.
- Model üstteki model seçicisinden seçilir (`text-embedding-3-small`,
  `nomic-embed-text`, `bge-m3` vb.).
- **Dimensions** alanı isteğe bağlıdır; 0 ise gönderilmez. Sadece vektör kısaltmayı
  destekleyen modellerde anlamlıdır (`text-embedding-3-*` gibi).
- Sonuçlar:
  - ilk metne göre cosine similarity sıralaması,
  - tam cosine similarity matrisi (renk yoğunluğu skora göre),
  - her vektörün normu ve ilk değerleri,
  - vektörü JSON olarak kopyalama ve tüm sonuçları JSON indirme.
- İstek sırasında **Stop** vardır; abort edilen istek sonuç üretmez.
- Girilen metinler `minimalnextollamachat.embeddings` anahtarında saklanır.
- Vektörler kalıcı değildir; sayfadan çıkınca sonuç kaybolur.
- RAG, vektör veritabanı veya doküman indeksleme yoktur; bu sayfa bağımsız bir analiz
  aracıdır.

## 4. Görsel üretimi

### `/images` sayfası

- Prompt, **Size** (serbest metin, örn. `1024x1024`), **Quality** (Auto / Standard / HD /
  Low / Medium / High), **Images** (1–4) alanları.
- `POST /api/images` → `POST {baseUrl}/images/generations`.
- Önce `response_format: "b64_json"` istenir; sağlayıcı bu alanı 400/422 ile reddederse
  istek alansız tekrar denenir.
- Yanıt hem `b64_json` hem `url` biçiminde okunur; ayrıca `images` dizisi veya doğrudan
  `image` alanı da desteklenir.
- Sonuçlar önizlenir; base64 görseller doğrudan indirilebilir, URL görseller yeni sekmede
  açılır.
- **Stop** isteği iptal eder.
- Prompt/size/quality/n `minimalnextollamachat.images` anahtarında saklanır; üretilen
  görseller saklanmaz.
- Görsel bağlantısı ayrıdır: base URL boşsa chat bağlantısı, doluysa kendi key/header'ı
  kullanılır.
- API route'u 429/529 durumlarında 3 denemeye kadar bekleyerek tekrar dener.

### Sohbetten doğrudan üretim

- Mesaj kutusuna **`/image <prompt>`** yazılabilir.
- Veya mesaj kutusunun solundaki **✨** düğmesiyle **Image mode** açılır.
- Görsel, Images sayfasındaki bağlantı ve modelle üretilir; o turda chat modeli çağrılmaz.
- Kullanıcı mesajı + asistan mesajı olarak sohbete eklenir; görsel asistan balonunda
  önizlenir ve indirilebilir.
- Chat ve görsel üretimi aynı anda çalışmaz (`isStreaming`); **Stop** görsel isteğini iptal
  eder.
- Prompt'suz `/image` gönderilirse "Add a prompt after /image." uyarısı çıkar.
- Bu modda `imageAutoApprove` dikkate alınmaz; kullanıcı açıkça istediği için onay sorulmaz.

### Modelin kendi kararıyla üretim (`generate_image`)

- Image modeli ve bağlantısı ayarlıysa chat modeline **`generate_image`** aracı sunulur.
- Araç tanımı yalnızca `prompt` parametresi alır; size/quality Images sayfasında kalır.
- Model "draw a cat", "make a logo" gibi isteklerde aracı çağırabilir.
- Tool kartında prompt, durum ve **Run / Deny** görünür; görsel üretildiğinde kartta
  önizleme + indirme çıkar.
- Varsayılan olarak onay ister. Images sidebar'ındaki
  **"Let the chat model generate images without asking"** açılırsa model onaysız üretir.
- Modele dönen tool sonucu kısa bir metindir (`Generated 1 image with …`); görsel byte'ları
  modele gönderilmez.
- Sadece yeni görsel üretir; ekli bir görseli düzenleme (edit/img2img) yoktur.
- Chat modelinin tool calling desteklemesi gerekir. Chat Completions ve Responses aynı
  tool döngüsünü kullanır.

### Sağlayıcılar ve Ollama notu

- OpenAI (`gpt-image-*`, `dall-e-3`), Azure OpenAI / Foundry, LocalAI, ComfyUI OpenAI
  köprüleri ve OpenAI uyumlu diğer görsel sunucuları.
- Ollama'nın deneysel `/v1/images/generations` endpoint'i yalnızca **0.32.5 ve öncesinde**,
  **macOS'ta** çalışır. **0.32.6+ sürümlerinde endpoint kaldırılmıştır**; güncel Ollama
  hata döndürür. Güncel Ollama için ComfyUI/LocalAI gibi bir OpenAI uyumlu köprü kullanın.
- Görsel üretimi streaming değildir; sağlayıcı yanıtı bitene kadar beklenir.
- Üretilen görseller sayfa yenilenince kaybolur; sohbet içindekiler sohbet export'una dahil
  olur.

## 5. Karar modelleri (Decide)

### Sağlayıcılar

- **TypeSafe System One (varsayılan):** `https://api.typesafe.ai/v1`,
  `POST {baseUrl}/systemone`; TypeSafe API key; model listesi `/models` üzerinden
  (`jev-latest`, `jev-preview`, sürümlü Jev kimlikleri).
- **OpenRouter Decisions:** `POST https://openrouter.ai/api/alpha/decisions`; OpenRouter API
  key. Model listesi `output_modalities=decisions` filtresiyle yüklenir; testte 45 model
  geldi (Jev 1.14/1.13, GPT-6 Luna Decisions, Liquid d1.2, Microsoft Decision 1.1 vb.).
- OpenRouter model listesi base URL'i `https://openrouter.ai/api/v1`; decisions endpoint'i
  bir seviye yukarıdadır (`/api/alpha/decisions`). Proxy bu dönüşümü yapar.
- OpenRouter uzun bağlamı otomatik açar; **Long context** yalnızca TypeSafe'te gönderilir.
- TypeSafe 429/529 durumlarında 3 denemeye kadar retry edilir; `retry-after` dikkate alınır.

### Girdi

- **State:** düz metin veya JSON (obje/dizi). JSON objeleri yapısal olarak gönderilir;
  sorularda alanlara `` `review` `` veya `` `ticket.messages[0].text` `` gibi referans
  verilebilir.
- **Görseller:** PNG/JPEG, 16 MB'a kadar, birden fazla. Görseller bellekte tutulur,
  workspace ile kaydedilmez.
  - TypeSafe: top-level `assets` map'i + state içine `image_1`, `image_2`, … referansları;
    `TypeSafe-Danger-Zone-Images: true` başlığı.
  - OpenRouter: `state` dizisine `image_url` parçaları.
- **Örnekler:** Support ticket ve ürün incelemesi (JSON state) hazır workspace'leri.

### Soru tipleri

| Tip | Davranış | Sınır |
| --- | --- | --- |
| **Choice** | Seçeneklerden birini seçer; her seçenek için olasılık + confidence | En fazla 255 seçenek; isimler benzersiz |
| **Noul** | Bir koşulun doğru olma olasılığı | 0.7+ "yes", 0.3- "no" olarak okunur (başlangıç eşiği) |
| **Score** | Sıralı seviyelerde beklenen konum + her seviyenin olasılığı + confidence | 2–10 seviye, en düşükten yükseğe |
| **Box** | Görselde bir hedefin dört kenarı + confidence | Jev 1.14 + TypeSafe endpoint (doğrudan veya OpenRouter üzerinden) |

- Tüm sorular tek istekte gönderilir ve bağımsız yanıtlanır.
- Soru adı yanıtın anahtarıdır ve modele gösterilmez.
- Box sorusu için en az bir görsel gerekir; görsel yoksa istemci doğrulaması hata verir.
- Box yanıtı küçük bir kutu diyagramı ve `top/bottom/left/right` koordinatlarıyla gösterilir.

### Sonuç ve araçlar

- Choice/Score/Box confidence; Noul olasılık gösterir.
- Yanıt modeli, input token sayısı, süre ve varsa OpenRouter maliyeti (`usage.cost`) gösterilir.
- **Request JSON** ve **Response JSON** blokları açılıp kopyalanabilir; görsel verisi
  megabayt olabileceği için blok yalnızca açıldığında serialize edilir.
- Çalıştırma sonrası state/sorular değişirse "edited since this run" uyarısı çıkar.
- `Load example`, **Decide** (Ctrl+Enter) ve **Stop** vardır.
- State ve sorular `minimalnextollamachat.decision` anahtarında saklanır; görseller
  saklanmaz.

### Sınırlar / notlar

- OpenRouter decision model listesi dinamiktir; her model her soru tipini/görseli
  desteklemeyebilir. Box yalnızca TypeSafe endpoint'lerinde çalışır.
- Görsel düzenleme yoktur; yalnızca state'e görsel eklenir.
- TypeSafe görselleri PNG/JPEG ve 16 MB sınırına tabidir; API ayrıca piksel boyutlarını
  doğrular.
- OpenRouter görselleri model yeteneklerine göre farklı boyut/format sınırlarına tabidir.

## 6. MCP araçları

### Server yönetimi

- Sidebar → **MCP servers** → **Add MCP server**.
- Alanlar: isim, URL (`http://` veya `https://`), opsiyonel header'lar (her satıra
  `Name: value`).
- Server satırında:
  - aç/kapat checkbox'ı,
  - tool sayısı / loading / error durumu,
  - yeniden bağlanma (refresh),
  - silme,
  - genişletildiğinde URL, **Run tools without asking** ve tool listesi.
- Server URL'leri ve header'lar `localStorage`'da (config içinde) tutulur.
- Tool listesi server eklendiğinde, açıldığında veya URL/header değiştiğinde yeniden
  yüklenir.
- Yalnızca **HTTP** MCP server'ları desteklenir: önce Streamable HTTP, olmazsa eski
  HTTP+SSE transport denenir.
- `stdio` server'lar için `mcp-proxy` gibi bir HTTP köprüsü gerekir.
- Docker'da `localhost` container'dır; host'taki server için `host.docker.internal`
  kullanılmalıdır.
- `ALLOWED_MCP_HOSTS` ile hangi host'lara bağlanılabileceği sınırlanabilir.

### Model tarafı

- Her tool, modele `<server>__<tool>` biçiminde sunulur; isim slug'lanır, 64 karaktere
  kısaltılır ve çakışmalar `_2`, `_3` ile çözülür.
- Tool şemasındaki `$schema` gibi meta anahtarlar bazı sağlayıcılar reddettiği için
  temizlenir.
- Model tool call isterse kart gösterilir; **Run** onayı olmadan çalışmaz (server bazında
  auto-approve açılmadıkça).
- Auto-approve yalnızca değişiklik/yönlendirme yapmayan, güvenilen server'larda
  kullanılmalıdır; tool sonuçları prompt injection içerebilir.
- Tool sonucu düz metne çevrilir; 50.000 karakterden sonrası kesilir. Görsel/ses/PDF gibi
  non-text içerikler `[image … omitted]`, `[audio … omitted]`, `[resource …]` olarak
  geçer.
- Bir mesajda en fazla 10 tur tool call yapılır.
- MCP çağrıları da uygulama sunucusu üzerinden gider; CORS sorunu yaşanmaz.

## 7. Ayarlar ve kalıcılık

### localStorage anahtarları

| Anahtar | İçerik |
| --- | --- |
| `minimalnextollamachat.config` | Chat, image, decision, MCP ve model ayarları; API anahtarları |
| `minimalnextollamachat.embeddings` | Embeddings sayfasındaki metinler |
| `minimalnextollamachat.decision` | Decide state'i ve soruları (görseller hariç) |
| `minimalnextollamachat.images` | Images sayfası prompt/size/quality/n (sonuçlar hariç) |

- API anahtarları ve MCP header'ları da config içinde saklanır.
- Sohbet mesajları `localStorage`'da tutulmaz; yalnızca React state'indedir.
- **Save conversation** `{ exportedAt, messages }` biçiminde JSON indirir.
- **Restore conversation** düz dizi veya `{ messages }` kabul eder; her mesajın geçerli
  role ve string content'e sahip olması gerekir; ek alanlar (görseller, tool call'lar,
  generatedImages) korunur.
- **Clear conversation** mesajları temizler.

### Varsayılanlar

- Base URL: `https://api.openai.com/v1`
- Chat API: Chat Completions
- Temperature: `0.7`
- Seed: `0`, kullanım kapalı
- Reasoning: `off`
- System prompt: kapalı
- TypeSafe: `https://api.typesafe.ai/v1`, `jev-latest`
- OpenRouter model: `typesafe/jev-1.14`
- Image connection: chat bağlantısına fallback
- `imageAutoApprove`: `false`

## 8. API katmanı

Tüm route'lar `runtime = "nodejs"` ve `dynamic = "force-dynamic"` kullanır.

| Route | Yönlendirme | Not |
| --- | --- | --- |
| `POST /api/chat` | `{baseUrl}/chat/completions` | Stream SSE pass-through |
| `POST /api/responses` | `{baseUrl}/responses` | Stream SSE pass-through |
| `POST /api/embeddings` | `{baseUrl}/embeddings` | Toplu input |
| `POST /api/images` | `{baseUrl}/images/generations` | 429/529 retry |
| `POST /api/systemone` | TypeSafe `/systemone` veya OpenRouter `/alpha/decisions` | 429/529 retry; long-context/image header |
| `GET /api/models` | `{baseUrl}/models` | `output_modalities=decisions` filtresi |
| `POST /api/mcp` | MCP server `list` / `call` | `ALLOWED_MCP_HOSTS` |

Ortak proxy davranışı (`src/app/lib/upstream.ts`):

- Base URL ve API key browser'dan `x-api-base-url`, `x-api-key`,
  `x-api-auth-header` header'larıyla gelir.
- `ALLOWED_API_HOSTS` doluysa host allowlist kontrolü yapılır; boşsa tüm host'lar serbest.
- Auth header `Auto` ise Azure host'larında `api-key`, diğerlerinde Bearer kullanılır.
- Upstream JSON değilse 502 ve anlaşılır hata; upstream hata gövdesi olduğu gibi geçirilir.
- `proxyPost` `body.model` yoksa 400 döner.
- `stream: true` ise upstream body SSE olarak aynen aktarılır.
- 429/529 retry yalnızca ilgili route'larda açıktır; chat/embeddings gibi route'larda yoktur.

## 9. Güvenlik ve sınırlar

- Tarayıcı upstream'e doğrudan gitmez; tüm istekler sunucu proxy'sinden geçer. Bu CORS'u
  önler ve anahtarın tarayıcı ağ panelinde görünmesini engeller (uygulamanın kendi
  sunucusuna yine gider).
- Uygulamanın kendi kimlik doğrulaması yoktur. İnternete açık kullanılırsa önüne bir auth
  katmanı/reverse proxy konmalıdır.
- `ALLOWED_API_HOSTS` ve `ALLOWED_MCP_HOSTS` ile SSRF yüzeyi daraltılabilir; ikisi de
  boşsa her host'a istek atılabilir.
- MCP auto-approve ve image auto-approve maliyet/yan etki riski taşır; varsayılan olarak
  kapalıdır.
- Tool sonuçları ve model çıktıları güvenilmeyen içeriktir; prompt injection'a karşı
  onay adımı vardır.
- API anahtarları düz metin `localStorage`'da tutulur; paylaşılan bilgisayarda dikkat
  edilmelidir.
- Sınırlar:
  - Decide Choice: en fazla 255 seçenek.
  - Decide Score: en fazla 10 seviye.
  - Bir mesajda en fazla 10 tool turu.
  - MCP tool sonucu: 50.000 karakter.
  - Decide görselleri: PNG/JPEG, 16 MB, API'nin piksel sınırları.
  - Images sayfası: 1–4 görsel.
  - Sohbet görsel eki: tek görsel.
- Görsel üretimi ve tool çağrıları uzun sürebilir; **Stop** abort sinyali gönderir.

## 10. Dağıtım / CI

- **Yerel:** `npm install` → `npm run dev` (Turbopack) → `http://localhost:3000`.
- **Production:** `npm run build` → `npm start`.
- Next.js `output: "standalone"`; React Compiler açık.
- Statik export desteklenmez; route handler'lar gerekir.
- **Dockerfile:** Node 22 Alpine, multi-stage, non-root `nextjs` kullanıcısı, port 3000,
  `NEXT_TELEMETRY_DISABLED=1`, `HOSTNAME=0.0.0.0`.
- **GHCR workflow:** `main` push → `latest` + `sha-*`; `v*` tag → semver; PR → sadece
  build; manuel `workflow_dispatch`; multi-arch `linux/amd64` + `linux/arm64`; concurrency
  ile eski build iptal.
- **Docker Hub:** `GenerateDockerImage.bash` ile manuel buildx + push.
- **Env:**
  - `ALLOWED_API_HOSTS` — chat, embeddings, images, Decide upstream host'ları.
  - `ALLOWED_MCP_HOSTS` — MCP server host'ları.
  - `NEXT_TELEMETRY_DISABLED` — opsiyonel.
- Docker'da host makinedeki Ollama/LM Studio için `host.docker.internal`; Linux'ta
  `--add-host=host.docker.internal:host-gateway`.
- Node 18+ (README), Docker image Node 22.

## 11. Bilinen eksikler / sonraki adımlar

- Sohbet kalıcı değil; sayfa yenilenince kaybolur. IndexedDB/DB ile kalıcı hale
  getirilebilir.
- Images sayfası sonuçları sayfadan çıkınca kaybolur; sonuç geçmişi yok.
- Görsel düzenleme (edit, inpainting, img2img) yok.
- Ollama görsel üretimi yalnızca eski 0.32.5/macOS ile sınırlı.
- MCP yalnızca HTTP; stdio, OAuth ve server keşfi yok. MCP görsel/ses içeriği modele
  aktarılmıyor.
- Embeddings için ayrı sağlayıcı/anahtar yok; RAG veya vektör DB yok.
- Model listelerinde yetenek filtresi yok (vision, tool, image, embedding ayrımı
  yapılmıyor); yanlış model seçimi API hatasına yol açabilir.
- Responses API tool akışı kod olarak ortak, ancak bu oturumda ayrıca mock'lanmadı;
  Chat Completions tarafı test edildi.
- Görsel tool'u yalnızca prompt alır; size/quality/negative prompt gibi parametreler
  model tarafından ayarlanamaz.
- Görsel üretiminde ilerleme yüzdesi/streaming yok; sağlayıcı yanıtı beklenir.
- Otomatik test yok; doğrulama `tsc`, ESLint, `next build` ve manuel/mock testlerle
  yapıldı. Gerçek OpenAI/Ollama/TypeSafe anahtarlarıyla entegrasyon testi yapılmadı.
- Uygulama içi kullanıcı hesapları, çok kullanıcılı izolasyon, sunucu tarafı sohbet
  geçmişi yok.

## 12. Doğrulama durumu

Bu çalışma ağacında çalıştırılanlar:

- `npx tsc --noEmit` — temiz.
- `npm run lint` — temiz.
- `npm run build` — başarılı; `/`, `/chatstream`, `/embeddings`, `/images`, `/decide`,
  `/api/chat`, `/api/responses`, `/api/embeddings`, `/api/images`, `/api/systemone`,
  `/api/models`, `/api/mcp` route'ları üretildi.
- Mock OpenAI uyumlu sunucuyla:
  - görsel üretimi sayfası: model listesi, `b64_json`/`url`, `response_format` retry,
    hata gösterimi, çoklu görsel,
  - sohbet `/image` ve ✨ Image mode,
  - `generate_image` tool call: Run, Deny, auto-approve,
  - modelin tool çağrısı ve tool sonucunun modele dönmesi.
- Açık OpenRouter model listesi (`output_modalities=decisions`) gerçek API'den alındı;
  TypeSafe ve OpenRouter route'ları geçersiz anahtarla 401'e kadar test edildi.
- MCP canlı bir server ile bu oturumda test edilmedi; mevcut kod ve transport akışı
  incelendi.

## 13. Dosya haritası

| Yol | İçerik |
| --- | --- |
| `src/app/page.tsx` | `/` sohbet sayfası kabuğu |
| `src/app/chatstream/page.tsx` | `/chatstream` kabuğu |
| `src/app/embeddings/page.tsx` | `/embeddings` kabuğu |
| `src/app/images/page.tsx` | `/images` kabuğu |
| `src/app/decide/page.tsx` | `/decide` kabuğu |
| `src/app/layout.tsx` | Root layout, fontlar, metadata, client app shell |
| `src/app/components/ChatApp.tsx` | URL → sayfa eşlemesi; sayfa panelleri |
| `src/app/components/MainLayout.tsx` | Sidebar, header, model seçici, navigasyon |
| `src/app/components/Sidebar.tsx` | Sayfaya göre ayarlar; export/import/clear |
| `src/app/components/ChatContainer.tsx` | Mesaj listesi + input |
| `src/app/components/MessageList.tsx` | Mesajları listeler, otomatik scroll |
| `src/app/components/MessageBubble.tsx` | Markdown, reasoning, görseller, tool kartları, hata |
| `src/app/components/MessageInput.tsx` | Metin/görsel girişi, `/image`, Image mode |
| `src/app/components/ToolCallCard.tsx` | Tool call, Run/Deny, sonuç, üretilen görseller |
| `src/app/components/ModelSelect.tsx` | Model arama/listeleme/yenileme/manuel ID |
| `src/app/components/ConnectionSettings.tsx` | Base URL, key, auth header, Chat API |
| `src/app/components/TemperatureSlider.tsx` | Temperature 0–2 |
| `src/app/components/SeedControl.tsx` | Seed ve Responses uyarısı |
| `src/app/components/ReasoningControl.tsx` | Reasoning effort |
| `src/app/components/SystemPromptControl.tsx` | System prompt |
| `src/app/components/McpSettings.tsx` | MCP server ekleme/yönetme |
| `src/app/components/EmbeddingsPanel.tsx` | Embeddings UI |
| `src/app/components/ImagesPanel.tsx` | Görsel üretimi UI |
| `src/app/components/ImagesSettings.tsx` | Görsel bağlantısı, auto-approve |
| `src/app/components/DecisionPanel.tsx` | Decide UI, sorular, görseller, JSON blokları |
| `src/app/components/DecisionSettings.tsx` | TypeSafe/OpenRouter provider ayarları |
| `src/app/store/AppContext.tsx` | Config, sohbet, tool döngüsü, MCP, image üretimi |
| `src/app/lib/types.ts` | Tüm tipler ve `AppConfig` |
| `src/app/lib/config.ts` | Varsayılan config, URL normalizasyonu, localStorage |
| `src/app/lib/openai.ts` | Chat Completions, SSE, tool parse, model listesi |
| `src/app/lib/responses.ts` | Responses API, input dönüşümü, tool call/output |
| `src/app/lib/upstream.ts` | Proxy, host allowlist, retry, auth header |
| `src/app/lib/mcp.ts` | MCP list/call, tool registry, isim slug |
| `src/app/lib/mcpClient.ts` | MCP SDK transport, sonuç metnine çevirme |
| `src/app/lib/embeddings.ts` | Embeddings çağrısı, cosine/norm |
| `src/app/lib/images.ts` | Görsel çağrısı, b64/url parse, `generate_image` tool |
| `src/app/lib/systemone.ts` | TypeSafe/OpenRouter request, Choice/Noul/Score/Box, görseller |
| `src/app/lib/toast.ts` | React Toastify sarmalayıcısı |
| `src/app/api/chat/route.ts` | Chat proxy |
| `src/app/api/responses/route.ts` | Responses proxy |
| `src/app/api/embeddings/route.ts` | Embeddings proxy |
| `src/app/api/images/route.ts` | Image generation proxy |
| `src/app/api/systemone/route.ts` | TypeSafe/OpenRouter decision proxy |
| `src/app/api/models/route.ts` | Model listesi proxy |
| `src/app/api/mcp/route.ts` | MCP list/call proxy |
| `Dockerfile` | Multi-stage standalone image |
| `GenerateDockerImage.bash` | Docker Hub multi-arch build/push |
| `.github/workflows/docker.yml` | GHCR multi-arch build/push |
| `README.md` | Kullanıcı dokümanı |
| `features.md` | Bu doküman |

`copilot_works/` içindeki dosyalar geliştirme sırasında kullanılmış geçici/referans
dosyalarıdır; uygulama runtime'ının parçası değildir. `.idea/` IDE ayarları, `public/`
altındaki SVG'ler ise Next.js başlangıç görselleridir.

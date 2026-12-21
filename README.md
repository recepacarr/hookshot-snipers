# Hookshot Snipers

Tarayıcıda oynanan, online çok oyunculu kanca + keskin nişancı arena oyunu.
Three.js (istemci) + Colyseus 0.18 (sunucu).

## Özellikler
- **Büyük, kapalı şehir haritası** (7×7 blok): gökdelenler, çatılar, sokaklar, meydan. Şehrin kenarı kesintisiz yüksek binalarla çevrili, dışarıda uzanan bir skyline var; şehirden çıkılamaz, düşerek ölüm yok.
- **5 keskin nişancı tüfeği** (animasyonlu sürgü, şarjör değişimi, kovan atma, inceleme, dürbün, tema efektleri)
  - BUZKIRAN ❄️ ve MAGMA 🔥 (ücretsiz), VOLTAJ ⚡ (400), ZEHİR ☣️ (650), GALAKSİ 🌌 (1000)
- **5 bıçak**: TAKTİK (ücretsiz), NEON KARAMBİT (200), BUZ HANÇERİ (350), LAV SATIRI (500), GECE KILICI (750)
- **Bilek kanca atıcısı**: uçan kanca başı, dalgalanan ışın halat, çapa halkası, güçlü çekiş, çatı kenarına tırmanma desteği
  - Ekrandaki kanca göstergesi kancanın nereye gideceğini gösterir; nişangah boşa bakıyorsa en yakın uygun yüzey otomatik seçilir
- **Nişan yardımı**: isabet kutuları geniş, düşmanın üstündeyken fare yavaşlar, nişangah kırmızıya döner
- **Vuruş efektleri**: animasyonlu vuruş işareti, uçan hasar sayıları, düşman parlaması, leş afişi ve seri (ÇİFT / ÜÇLÜ LEŞ…), patlama parçacıkları
- **Oyunun kendi müziği** (WebAudio ile anlık üretilir; menü ve maç parçaları, ayarlardan ses seviyesi)
- **Online FFA** (Colyseus): oda başına 12 oyuncu, 20 leş ya da 5 dakika; isabetler sunucuda doğrulanır
- **Botlarla antrenman** modu
- Coin kazan (leş 10, kafadan 15), mağazadan silah, bıçak ve kanca ışını rengi al (tarayıcıda kaydedilir)

## Yerelde çalıştırma
```bash
npm install
npm start
# http://localhost:2567
```

## Render'a deploy
`render.yaml` Blueprint ile; `main` dalına her push otomatik deploy edilir.

## Kontroller
| Tuş | İşlev |
|---|---|
| WASD | Hareket |
| Boşluk (yerde) | Zıpla |
| Boşluk (havada) | Kanca at (yerden çift Boşluk = zıpla + kanca) · kancadayken: bırak + sıçra |
| E | Kanca at / bırak |
| Sol tık / Sağ tık | Ateş-bıçak / dürbün |
| V | Kayma |
| F | Silahı incele |
| 1, 2, 3, Q, tekerlek | Silah değiştir |
| R | Şarjör |
| Tab | Skor tablosu |

## Krediler
- Karakter modeli: "Roblox - Roblox" — Назар Окружко (Sketchfab), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rig ve animasyonlar oyunda prosedürel olarak eklenir.

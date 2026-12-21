# Hookshot Snipers

Tarayıcıda oynanan, online çok oyunculu kanca + keskin nişancı arena oyunu.
Three.js (istemci) + Colyseus 0.18 (sunucu).

## Özellikler
- **Şehir haritası**: gökdelenler, çatılar, sokaklar, park, meydan ve çeşme, deniz kıyısı (tüm oyuncularda aynı, seed'li üretim)
- **İki detaylı keskin nişancı tüfeği**
  - **BUZKIRAN** (buz): 5'lik şarjör, gövde 90 / kafa 150 hasar, buz kristalleri, kar efekti
  - **MAGMA** (lav): 7'lik şarjör, daha hızlı atış, parlayan lav çatlakları, kıvılcım/duman
  - Animasyonlu sürgü (bolt), şarjör değişimi, kovan atma, inceleme animasyonu, dürbün
- **Bıçak** (3): yakın dövüş
- **Kanca eldiveni (E)**: parlayan ışın halat; duvara, çatıya ya da düşmana takılıp uç
- **Uçan tekme (F)**, **kayma (C/Ctrl)**, çift zıplama
- **Karakter**: rig'lenmiş GLB karakter (eklem hiyerarşisi + prosedürel koşma/zıplama/kayma/nişan animasyonları), birinci şahısta kendi kolları
- **Online FFA** (Colyseus): oda başına 12 oyuncu, 20 leş ya da 5 dakika; isabetler sunucuda doğrulanır
- **Botlarla antrenman** modu (çevrimdışı, zorluk ayarlı)
- Coin kazan, mağazadan kanca ışını rengi al (tarayıcıda kaydedilir)

## Yerelde çalıştırma
```bash
npm install
npm start
# http://localhost:2567
```

## Render'a deploy
1. Bu repoyu GitHub'a yükle.
2. Render → **New → Blueprint** → bu repoyu seç (`render.yaml` otomatik okunur).
   Ya da **New → Web Service**: Build `npm install`, Start `npm start`.
3. Deploy bitince verilen `https://...onrender.com` adresini aç; online oda aynı adresten çalışır.

> Render'ın ücretsiz planında sunucu 15 dakika boşta kalınca uyur; ilk açılış ~30-60 sn sürebilir.

## Kontroller
| Tuş | İşlev |
|---|---|
| WASD / Boşluk | Hareket / zıpla (havada bir kez daha) |
| Sol tık / Sağ tık | Ateş-bıçak / dürbün |
| E (basılı) | Kanca |
| F | Uçan tekme |
| C / Ctrl | Kayma |
| 1, 2, 3, Q, tekerlek | Silah değiştir |
| R | Şarjör |
| V | Silahı incele |
| Tab | Skor tablosu |

## Krediler
- Karakter modeli: "Roblox - Roblox" — Назар Окружко (Sketchfab), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rig ve animasyonlar oyunda prosedürel olarak eklenir.

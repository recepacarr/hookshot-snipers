# Hookshot Snipers

Tarayıcıda oynanan, online çok oyunculu kanca + keskin nişancı arena oyunu.
Three.js (istemci) + Colyseus 0.18 (sunucu).

## Özellikler
- **Keskin nişancı tüfeği**: dürbün (sağ tık), kafadan tek atış, 5'lik şarjör
- **Bıçak**: yakın dövüş, daha hızlı koşma
- **Kanca (E)**: duvarlara, platformlara ya da düşmanlara takılıp uç
- **Uçan tekme (F)**: düşmanı boşluğa it; son 6 saniyede vuran kişi leşi alır
- Çift zıplama, boşluk üstünde süzülen adalar
- **Online FFA** (Colyseus): oda başına 12 oyuncu, 20 leş ya da 5 dakika
- **Botlarla antrenman** modu (çevrimdışı, zorluk ayarlı)
- Coin kazan, mağazadan silah/kanca kaplaması al (tarayıcıda kaydedilir)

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
| 1, 2, Q, tekerlek | Silah değiştir |
| R | Şarjör |
| Tab | Skor tablosu |

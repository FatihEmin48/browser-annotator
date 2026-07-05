# Etiketleme Aracı

Nesne tespiti veri setleri hazırlamak için tarayıcı üzerinde çalışan, sunucu gerektirmeyen bir görüntü etiketleme (annotation) aracı.

🔗 **Canlı:** https://fatihemin48.github.io/browser-annotator/

## Özellikler

- Birden fazla görsel yükleme, tümü tarayıcıda (IndexedDB) saklanır — sayfa yenilense de veriler kaybolmaz
- Sınıf yönetimi: istediğiniz kadar sınıf tanımlayıp renklendirebilirsiniz
- Fare ile kutu çizme, taşıma ve köşe tutamaçlarından yeniden boyutlandırma
- Görsel başına birden fazla kutu, her biri farklı sınıfa atanabilir
- **YOLO** formatında dışa aktarma (`images/`, `labels/*.txt`, `classes.txt`)
- **COCO** formatında dışa aktarma (`images/`, `annotations.json`) — Faster R-CNN gibi COCO tabanlı çerçevelerle uyumlu

Hiçbir görsel ya da etiket bir sunucuya gönderilmez; her şey kendi tarayıcınızda kalır.

## Dosyalar

- `index.html` / `style.css` — arayüz
- `app.js` — durum yönetimi, tuval (canvas) etkileşimleri, dışa aktarma mantığı
- `db.js` — IndexedDB üzerinde küçük bir anahtar-değer katmanı

## Yerelde çalıştırma

```bash
python3 -m http.server 8000
```

ardından tarayıcıdan `http://localhost:8000` adresine gidilir.

## Bilinen sınırlamalar

- Kutu çizme fare etkileşimine göre tasarlandı; dokunmatik ekranlarda (mobil) arayüz bozulmaz ama çizim için optimize edilmemiştir.
- Bir sınıf silindiğinde, o sınıfa ait mevcut kutular "(sınıf silindi)" olarak işaretlenir ve dışa aktarımda atlanır.

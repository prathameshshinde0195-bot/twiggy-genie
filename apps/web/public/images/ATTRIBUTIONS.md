# Image Asset Library & Attribution

All 13 food photographs in `apps/web/public/images/` are **locally stored, watermark-free, royalty-free original editorial food photography** generated specifically for the Twiggy Genie India AI Open Round 2 demonstration using Antigravity's built-in Nano Banana image generator (zero third-party hotlinks or copyrighted brand logos).

| File | Category / Dishes Mapped |
|---|---|
| `banners/hero-spread.jpg` | Landing page hero banner (16:9) |
| `dishes/paneer-butter-masala.jpg` | Paneer Butter Masala, Kadai Paneer, Palak Paneer, Dal Makhani, Dal Tadka |
| `dishes/veg-biryani.jpg` | Veg Dum Biryani, Paneer Biryani, Jeera Rice, Lemon Rice, Curd Rice |
| `dishes/chicken-biryani.jpg` | Hyderabadi Chicken Biryani, Mutton Biryani, Egg Biryani, Butter Chicken, Chettinad Chicken, Rogan Josh |
| `dishes/masala-dosa.jpg` | Masala Dosa, Mysore Masala Dosa, Rava Upma |
| `dishes/idli-sambar.jpg` | Idli Sambar, Medu Vada |
| `dishes/pav-bhaji.jpg` | Pav Bhaji, Vada Pav, Dabeli, Pani Puri, Bhel Puri, Sprouts Chaat, Samosa |
| `dishes/hakka-noodles.jpg` | Veg Hakka Noodles, Veg Manchurian, Chilli Paneer, Schezwan Fried Rice, Egg Fried Rice, Kung Pao Chicken |
| `dishes/healthy-bowl.jpg` | Paneer Tikka Salad, Quinoa Salad, Grilled Chicken Bowl, Millet Khichdi |
| `dishes/prawn-curry.jpg` | Prawn Curry, Crab Masala, Fish Fry |
| `dishes/indian-thali.jpg` | Veg Thali, Veg Thali (Coastal), Chole Bhature, Aloo Paratha, category fallback |
| `dishes/desserts-royal.jpg` | Gulab Jamun, Rasmalai, Fruit Custard |
| `dishes/brownie.jpg` | Chocolate Brownie, Peanut Chikki |

Mapping logic lives in `apps/web/src/lib/images.ts` with automatic `onError` fallback to `/images/dishes/indian-thali.jpg`.

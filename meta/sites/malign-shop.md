# Shop · malign.shop

The [shop entrance](../../playground/shop.html) and its www alias offer age-specific destinations. Keep youth and adult content in separate serving roots. CSS visibility alone cannot enforce this separation.

| Host | Intended page | Behavior |
| --- | --- | --- |
| `shop.malign.me` | [Idea box](../../playground/ideas.html) | Children can design a postcard locally |
| `shop.malign.tech` | [Idea box](../../playground/ideas.html) | Teenagers can design a postcard locally |
| `shop.gameoflife.digital` | [Catalogue](../../shop-adults/catalogue.html) | Adults can browse print options and return to Books or Community |

The [postcard tool](../../playground/ideas.js) lets visitors save a picture on the device. Keep uploads disabled. Never ask youth for money, details or wallet access. The adult catalogue shows print information. A displayed price does not establish a checkout or payment facility.

## Verify

Run `node --test test/playground.test.js test/domain-routes.test.js test/adult-navigation.test.js`. Check the page body as well as status codes. Try direct requests for the adult catalogue and game API on both idea hosts. Check the four age aliases under `malign.shop`, including larger text on the adult catalogue.

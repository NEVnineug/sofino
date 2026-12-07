#!/usr/bin/env python3
"""Static site generator for the Sofino redesign.

Reads src/data/*.json (catalog data collected from sofino.ua) and renders
src/templates/*.html with Jinja2 into the repository root.

    python3 src/build.py
"""
import json, os, re, shutil, html, datetime
from collections import OrderedDict, Counter
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
DATA = os.path.join(SRC, 'data')
SITE_URL = 'https://sofino.ua'
# Path the site is served from. 404.html is shown for any missing URL, so it needs an
# absolute <base>: '/sofino/' for https://nevnineug.github.io/sofino/, '/' on your own domain.
BASE_PATH = '/sofino/'

# ---------------------------------------------------------------------------
# Business facts (all taken from the current sofino.ua)
# ---------------------------------------------------------------------------
CO = {
    'name': 'Софіно',
    'legal': 'ТОВ «Софіно»',
    'legal_full': 'Товариство з обмеженою відповідальністю «Софіно»',
    'phone_free': {'t': '0800 33 04 19', 'h': 'tel:0800330419'},
    'phones': [
        {'op': 'Kyivstar', 't': '096 410 45 59', 'h': 'tel:+380964104559'},
        {'op': 'Vodafone', 't': '095 118 08 67', 'h': 'tel:+380951180867'},
        {'op': 'Lifecell', 't': '073 754 54 76', 'h': 'tel:+380737545476'},
    ],
    'warranty_phone': {'t': '050 37 98 727', 'h': 'tel:+380503798727'},
    'telegram': 'https://t.me/sofino_ua',
    'viber': 'viber://chat?number=%2B380964104559',
    'email': 'diminishig@gmail.com',
    'facebook': 'https://www.facebook.com/Sofino.ua',
    'instagram': 'https://www.instagram.com/sofinomebel/',
    'youtube': 'https://www.youtube.com/channel/UC6HLCnK6BsVlJ21s_WPXTWA',
    'hours_sales': 'щодня 09:00–20:00',
    'hours_call': 'Пн–Пт 09:00–18:00',
    'legal_addr': 'м. Київ, вул. Магнітогорська, 1',
    'warehouse': 'м. Київ, вул. Червоноткацька, 46Г',
    'showroom': {
        'name': 'Інтер’єрний шоу-рум «Девуаль»', 'city': 'Одеса',
        'addr': 'вул. Середньофонтанська, 45, м. Одеса',
        'phone': {'t': '093 676 21 25', 'h': 'tel:+380936762125'},
        'hours': 'Пн–Пт 10:00–18:00, Сб 10:00–15:00, Нд — вихідний',
        'map': 'https://www.google.com/maps/search/?api=1&query=%D0%B2%D1%83%D0%BB.+%D0%A1%D0%B5%D1%80%D0%B5%D0%B4%D0%BD%D1%8C%D0%BE%D1%84%D0%BE%D0%BD%D1%82%D0%B0%D0%BD%D1%81%D1%8C%D0%BA%D0%B0%2C+45%2C+%D0%9E%D0%B4%D0%B5%D1%81%D0%B0',
        'embed': 'https://www.google.com/maps?q=%D0%B2%D1%83%D0%BB.+%D0%A1%D0%B5%D1%80%D0%B5%D0%B4%D0%BD%D1%8C%D0%BE%D1%84%D0%BE%D0%BD%D1%82%D0%B0%D0%BD%D1%81%D1%8C%D0%BA%D0%B0,+45,+%D0%9E%D0%B4%D0%B5%D1%81%D0%B0&output=embed',
    },
    'warehouse_map': 'https://www.google.com/maps/search/?api=1&query=%D0%9A%D0%B8%D1%97%D0%B2%2C+%D0%A7%D0%B5%D1%80%D0%B2%D0%BE%D0%BD%D0%BE%D1%82%D0%BA%D0%B0%D1%86%D1%8C%D0%BA%D0%B0+46%D0%93',
}

# Catalog structure (new information architecture)
GROUPS = [
    {'id': 'spalnya', 'name': 'Спальня', 'sub': 'Ліжка, гарнітури, шафи та комоди',
     'cats': ['krovati', 'spalni', 'shkafy-kupe', 'garderobna', 'komody', 'tumby-prikrovatnie', 'tualetnyye-stoly']},
    {'id': 'son', 'name': 'Матраци та текстиль', 'sub': 'Ортопедичні матраци, топери, подушки й ковдри',
     'cats': ['matrasy', 'matrasy-pruzhinnyie', 'matrasy-bespruzhinnyie', 'matrasy-tonkie', 'na-skladi',
              'matrasy-armeyskiye-dlja-voennykh-zsu', 'namatrasniki', 'pillows', 'blankets', 'sleeping-bags']},
    {'id': 'myaki', 'name': 'М’які меблі', 'sub': 'Дивани, дивани-ліжка, крісла та пуфи',
     'cats': ['divani', 'divani-krovati', 'divani-dla-kukhni', 'kresla', 'pufi', 'matratsi-myaki-mebli']},
    {'id': 'kukhnya', 'name': 'Кухня та їдальня', 'sub': 'Кухонні гарнітури, модулі, столи й стільці',
     'cats': ['kukhni', 'modulnyye-elementy-kukhni', 'stoly', 'chairs']},
    {'id': 'dim', 'name': 'Вітальня, передпокій, дитяча', 'sub': 'Меблі для кожної кімнати',
     'cats': ['gostinyye', 'prikhozhie', 'detskiye', 'polki']},
    {'id': 'robota', 'name': 'Робоче місце', 'sub': 'Для дому та офісу',
     'cats': ['stoly-kompyuternye', 'kresla-kompjuternye']},
]
NAMES = {
    'krovati': 'Ліжка', 'spalni': 'Спальні гарнітури', 'shkafy-kupe': 'Шафи-купе', 'garderobna': 'Гардеробні',
    'komody': 'Комоди', 'tumby-prikrovatnie': 'Приліжкові тумби', 'tualetnyye-stoly': 'Трюмо',
    'matrasy': 'Матраци', 'matrasy-pruzhinnyie': 'Пружинні матраци', 'matrasy-bespruzhinnyie': 'Безпружинні матраци',
    'matrasy-tonkie': 'Тонкі матраци', 'na-skladi': 'Матраци на складі',
    'matrasy-armeyskiye-dlja-voennykh-zsu': 'Армійські матраци', 'namatrasniki': 'Наматрацники',
    'pillows': 'Подушки', 'blankets': 'Ковдри', 'sleeping-bags': 'Спальні мішки',
    'divani': 'Дивани', 'divani-krovati': 'Дивани-ліжка', 'divani-dla-kukhni': 'Кухонні дивани',
    'kresla': 'М’які крісла', 'pufi': 'Пуфи та банкетки', 'matratsi-myaki-mebli': 'Матраци та м’які меблі',
    'kukhni': 'Кухні', 'modulnyye-elementy-kukhni': 'Модульні кухні', 'stoly': 'Столи', 'chairs': 'Стільці',
    'gostinyye': 'Вітальні', 'prikhozhie': 'Передпокій', 'detskiye': 'Дитячі меблі', 'polki': 'Полиці',
    'stoly-kompyuternye': 'Комп’ютерні столи', 'kresla-kompjuternye': 'Комп’ютерні крісла',
    'akcii': 'Акції',
}
# top nav order
NAV = ['krovati', 'divani', 'matrasy', 'kukhni', 'shkafy-kupe', 'spalni', 'komody', 'stoly', 'kresla']

# legacy URLs -> new pages (old links keep working)
REDIRECTS = {
    'article/14': 'dostavka/', 'article/13': 'oplata/', 'article/2329': 'oplata/#rozstrochka',
    'article/449': 'garantiya/', 'article/2347': 'garantiya/#povernennya', 'article/12': 'kontakty/',
    'article/2345': 'oferta/', 'otzyvy': 'vidguky/', 'support': 'pidtrymka/', 'cart': 'koshyk/',
    'banketki': 'pufi/', 'tekstil': 'katalog/#son', 'kitchen-furniture': 'katalog/#kukhnya',
    'mebel': 'katalog/', 'mebel-dla-ofisa': 'katalog/#robota', 'tverdopalivni-kotli': 'katalog/',
    'myagkaya-mebel': 'katalog/#myaki', 'shkafy': 'shkafy-kupe/', 'tumby': 'tumby-prikrovatnie/',
    'mebel-dla-prihojey': 'prikhozhie/', 'mebel-dla-garderobnoy': 'garderobna/',
}

# ---------------------------------------------------------------------------
def load(name):
    return json.load(open(os.path.join(DATA, name), encoding='utf-8'))

EMOJI = re.compile('[☀-➿⬀-⯿\U0001F000-\U0001FFFF⏩-⏺✅]')

def clean(t):
    t = EMOJI.sub('', t or '')
    t = re.sub(r'\s+', ' ', t).strip()
    return t

def fmt(n):
    if n is None: return ''
    return f'{int(n):,}'.replace(',', ' ')

def plural(n, one, few, many):
    n = abs(int(n)); n10, n100 = n % 10, n % 100
    if n10 == 1 and n100 != 11: return one
    if 2 <= n10 <= 4 and not 12 <= n100 <= 14: return few
    return many

SIZE_RE = re.compile(r'(\d{2,3})\s*[xхX×*]\s*(\d{3})')

def norm_badges(badges):
    out = []
    for b in badges:
        t = (b.get('t') or '').strip()
        if not t or t in ('В наявності', 'Немає в наявності'):
            continue
        if re.fullmatch(r'(ДО )?\d+%', t):
            out.append({'k': 'sale', 't': ('до ' if t.startswith('ДО') else '') + '−' + re.sub(r'[^\d%]', '', t)})
        elif 'ПОДАРУНОК' in t:
            out.append({'k': 'gift', 't': t.capitalize()})
        elif 'ДОСТАВК' in t:
            out.append({'k': 'free', 't': 'Безкоштовна доставка' + (' по Києву' if 'КИЄВУ' in t else '')})
        elif 'ВІДПРАВКА ЗАВТРА' in t:
            out.append({'k': 'free', 't': 'Відправка завтра'})
        elif 'РОЗПРОДАЖ' in t:
            out.append({'k': 'sale', 't': 'Розпродаж'})
        else:
            out.append({'k': '', 't': t.capitalize()})
    # unique
    seen, res = set(), []
    for b in out:
        if b['t'] not in seen:
            seen.add(b['t']); res.append(b)
    return res

def build_data():
    cats_raw = {c['slug']: c for c in load('cats.json')}
    prods_raw = load('prods.json')
    imgmap = load('imgmap.json')

    products = OrderedDict()   # id -> product
    for slug, c in cats_raw.items():
        for rank, p in enumerate(c['products']):
            pid = p['id']
            if not pid: continue
            d = prods_raw.get(p['url'], {})
            if pid not in products:
                imgs = imgmap.get(pid, {})
                nimg = len(imgs)
                if nimg == 0:
                    continue
                specs = d.get('specs') or []
                flat = {}
                for g in specs:
                    for k, v in g['items']:
                        flat.setdefault(k, v)
                size = flat.get('Cпальне місце') or flat.get('Розмір')
                if not size:
                    m = SIZE_RE.search(p['name'])
                    if m: size = f'{m.group(1)}x{m.group(2)} см'
                if size:
                    m = SIZE_RE.search(size)
                    size = f'{m.group(1)}×{m.group(2)}' if m else None
                img0 = imgs.get('0')
                price = p.get('price')
                old = p.get('old')
                if old and price and old <= price: old = None
                products[pid] = {
                    'id': pid, 'name': clean(p['name']), 'path': p['url'].strip('/') + '/',
                    'price': price, 'old': old,
                    'disc': round((1 - price / old) * 100) if old and price else None,
                    'badges': norm_badges(p.get('badges', [])),
                    'rating': d.get('rating') or p.get('rating'),
                    'reviews': d.get('reviewCount') or p.get('reviews') or 0,
                    'loan': p.get('loan'),
                    'avail': p.get('avail', True),
                    'cats': [], 'rank': {},
                    'nimg': nimg, 'ratio': (img0[1] / img0[0]) if img0 else 1,
                    'imgsz': {k: v for k, v in imgs.items()},
                    'specs': [g for g in specs if g['items']],
                    'brand': flat.get('Бренд'), 'country': flat.get('Країна виробник'),
                    'warranty': flat.get('Гарантія'), 'size': size, 'hard': flat.get('Жорсткість'),
                    'sizes': [s.replace(' см', '').replace('x', '×') for s in (d.get('sizes') or [])],
                    'desc': d.get('desc') or [], 'np': d.get('np'),
                    'reviewsList': [r for r in (d.get('reviewsList') or []) if r.get('t')],
                    'code': d.get('code') or pid,
                    'bc': d.get('bc') or [],
                }
            pr = products[pid]
            if slug not in pr['cats']:
                pr['cats'].append(slug)
                pr['rank'][slug] = rank

    # primary category: last breadcrumb that we have, else first listing
    for pr in products.values():
        prim = None
        for name, href in reversed(pr['bc']):
            s = href.strip('/')
            if s in cats_raw and s != 'akcii' and s in NAMES:
                prim = s; break
        if not prim:
            prim = next((c for c in pr['cats'] if c != 'akcii'), pr['cats'][0])
        pr['cat'] = prim
        # clean descriptions
        desc = []
        for tag, t in pr['desc']:
            t = clean(t)
            if t and not (desc and desc[-1][1] == t):
                desc.append([tag, t])
        pr['desc'] = desc

    cats = OrderedDict()
    used_aggs = {}
    all_slugs = [s for g in GROUPS for s in g['cats']] + ['akcii']
    for slug in all_slugs:
        c = cats_raw[slug]
        plist = [products[p['id']] for p in c['products'] if p['id'] in products]
        plist = list(OrderedDict((p['id'], p) for p in plist).values())
        agg = c.get('agg') or {}
        key = json.dumps(agg, sort_keys=True)
        own = bool(agg) and key not in used_aggs
        if agg: used_aggs.setdefault(key, slug)
        prices = [p['price'] for p in plist if p['price']]
        count = int(agg['count']) if own and agg.get('count') else None
        low = int(agg['low']) if own and agg.get('low') else (min(prices) if prices else None)
        rating = agg.get('rating') if own else None
        rcount = agg.get('ratingCount') if own else None
        seo = [[t, clean(x)] for t, x in c.get('seo', []) if clean(x)]
        faq = c.get('faq', [])
        cats[slug] = {
            'slug': slug, 'name': NAMES.get(slug, c['h1']), 'h1': clean(c['h1']),
            'title': clean(c.get('title')), 'desc': clean(c.get('desc')),
            'products': plist, 'count': count, 'low': low, 'rating': rating, 'rcount': rcount,
            'seo': seo, 'faq': faq,
            'img': f'assets/img/cat/{slug}.webp' if os.path.exists(os.path.join(ROOT, 'assets/img/cat', slug + '.webp')) else (f'assets/img/p/{plist[0]["id"]}-0-m.webp' if plist else None),
        }
    for g in GROUPS:
        for s in g['cats']:
            cats[s]['group'] = g['id']
    cats['akcii']['group'] = None
    return cats, products

# ---------------------------------------------------------------------------
def main():
    cats, products = build_data()
    blog = load('blog.json')
    blog_img = {'vse-o-derevjannykh-krovatjakh': 'blog-11-15_36_23', 'vybiraem-krovati-12-populjarnykh-voprosov-ot-pokupatelejj': 'blog-19-15_37_16',
                'kakojj-material-dlja-krovati-vybrat': 'blog-20-15_37_25', 'vybiraem-krovat-dlja-rebenka-3-kh-let': 'blog-22-15_49_24'}
    for b in blog:
        b['img'] = 'assets/img/ui/' + blog_img[b['slug']] + '.webp'
    env = Environment(loader=FileSystemLoader(os.path.join(SRC, 'templates')),
                      autoescape=select_autoescape(['html']), trim_blocks=True, lstrip_blocks=True)
    env.filters['fmt'] = fmt
    env.globals['OFERTA'] = load('oferta.json')
    env.globals['PATHS'] = {p['path'] for p in products.values()}
    env.globals.update(CO=CO, GROUPS=GROUPS, NAV=NAV, NAMES=NAMES, plural=plural, SITE_URL=SITE_URL, BASE_PATH=BASE_PATH,
                       YEAR=datetime.date.today().year, json=json)

    out_files = []

    def render(tpl, path, **ctx):
        depth = path.count('/') if path.endswith('/') else path.count('/')
        if path.endswith('/'):
            out = os.path.join(ROOT, path, 'index.html')
        else:
            out = os.path.join(ROOT, path)
        root = '../' * depth
        ctx.setdefault('canonical', SITE_URL + '/' + (path if path != 'index.html' else ''))
        html_ = env.get_template(tpl).render(R=root, PATH=path, cats=cats, **ctx)
        html_ = re.sub(r'\n\s*\n+', '\n', html_)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with open(out, 'w', encoding='utf-8') as f:
            f.write(html_)
        out_files.append(out)

    # remove previously generated pages (keep src, assets, git)
    manifest = os.path.join(SRC, '.generated')
    if os.path.exists(manifest):
        for p in open(manifest).read().split('\n'):
            if p and os.path.exists(p) and p.startswith(ROOT) and '/src/' not in p and '/assets/' not in p:
                os.remove(p)

    # ---------- reviews pool ----------
    pool = []
    for pr in products.values():
        for r in pr['reviewsList']:
            t = clean(r['t'])
            if 40 <= len(t) <= 420 and (r.get('r') or 5) >= 4 and r.get('n'):
                pool.append({'n': clean(r['n']), 'd': r['d'], 't': t, 'r': r.get('r') or 5, 'p': pr})
    pool.sort(key=lambda x: x['d'], reverse=True)
    # unique texts
    seen = set(); revs = []
    for r in pool:
        k = r['t'][:60]
        if k in seen: continue
        seen.add(k); revs.append(r)
    home_revs, used_cat = [], Counter()
    for r in revs:
        if used_cat[r['p']['cat']] >= 2 or len(r['t']) < 70: continue
        used_cat[r['p']['cat']] += 1
        home_revs.append(r)
        if len(home_revs) >= 9: break

    # ---------- home ----------
    akcii = cats['akcii']['products']
    hero_prod = products.get('2747684') or akcii[0]
    hits = OrderedDict()
    for s in ['krovati', 'divani', 'matrasy', 'shkafy-kupe', 'kukhni']:
        hits[s] = cats[s]['products'][:8]
    bento = ['krovati', 'divani', 'matrasy', 'kukhni', 'shkafy-kupe', 'spalni', 'komody', 'gostinyye', 'stoly',
             'kresla', 'detskiye', 'prikhozhie', 'divani-krovati', 'pillows']
    rated = [cats[s] for s in ['shkafy-kupe', 'komody', 'matrasy', 'spalni', 'prikhozhie', 'krovati'] if cats[s]['rating']]
    total_reviews = sum(int(c['rcount'] or 0) for c in cats.values() if c['rcount'])
    render('home.html', 'index.html', canonical=SITE_URL + '/', akcii=akcii, hero_prod=hero_prod, hits=hits,
           bento=bento, revs=home_revs, rated=rated, total_reviews=total_reviews, blog=blog,
           title='Інтернет-магазин меблів Софіно — меблі від українських виробників з гарантією',
           desc='Меблі для дому та офісу від понад 170 брендів: ліжка, дивани, матраци, кухні, шафи-купе. Офіційна гарантія, доставка по Україні, оплата частинами. Безкоштовна лінія 0800 33 04 19.')

    # ---------- catalog hub ----------
    render('katalog.html', 'katalog/', title='Каталог меблів — Софіно',
           desc='Каталог інтернет-магазину меблів Софіно: спальні, матраци, м’які меблі, кухні, вітальні, передпокої, дитячі та меблі для роботи.')

    # ---------- categories ----------
    for slug, c in cats.items():
        # facets
        brands = Counter(p['brand'] for p in c['products'] if p['brand'])
        sizes = Counter(p['size'] for p in c['products'] if p['size'])
        hards = Counter(p['hard'] for p in c['products'] if p['hard'])
        sibs = []
        if c['group']:
            g = next(g for g in GROUPS if g['id'] == c['group'])
            sibs = g['cats']
        render('category.html', slug + '/', c=c, sibs=sibs,
               brands=[b for b in brands.most_common() if b[1] >= 1][:12],
               sizes=sorted([s for s in sizes.items() if s[1] >= 1], key=lambda x: [int(v) for v in x[0].split('×')])[:12],
               hards=hards.most_common(6),
               title=(c['title'] or f"{c['h1']} — купити в інтернет-магазині Софіно"),
               desc=c['desc'] or f"{c['h1']} в інтернет-магазині Софіно: офіційна гарантія, доставка по Україні, оплата частинами.")

    # ---------- products ----------
    name_n = Counter(pr['name'] for pr in products.values())
    for pid, pr in products.items():
        c = cats[pr['cat']]
        related = [p for p in c['products'] if p['id'] != pid][:12]
        title = f"{pr['name']}{' (код ' + str(pid) + ')' if name_n[pr['name']] > 1 else ''} — купити за {fmt(pr['price'])} грн | Софіно"
        desc = (f"{pr['name']}: ціна {fmt(pr['price'])} грн. Офіційна гарантія, доставка по Україні, "
                f"оплата частинами та кредит. Замовляйте в інтернет-магазині Софіно.")
        render('product.html', pr['path'], p=pr, c=c, related=related, title=title, desc=desc)

    # ---------- info pages ----------
    info = [('dostavka/', 'dostavka.html', 'Доставка меблів по Україні — Софіно',
             'Умови доставки: Нова Пошта, адресна доставка, підйом на поверх, терміни 1–2 робочі дні в обласні центри.'),
            ('oplata/', 'oplata.html', 'Оплата, розстрочка та кредит — Софіно',
             'Способи оплати меблів: накладений платіж, картка, рахунок-фактура, оплата частинами від ПриватБанку, кредит ОТП Банк, Нова Пошта, Плати Пізніше.'),
            ('garantiya/', 'garantiya.html', 'Гарантія та повернення — Софіно',
             'Офіційна гарантія на всі товари. Обмін або повернення протягом 14 днів відповідно до Закону України «Про захист прав споживачів».'),
            ('kontakty/', 'kontakty.html', 'Контакти інтернет-магазину меблів Софіно',
             'Телефони, месенджери, e-mail, склад у Києві та шоу-рум «Девуаль» в Одесі. Безкоштовна лінія 0800 33 04 19.'),
            ('oferta/', 'oferta.html', 'Договір публічної оферти — Софіно',
             'Договір публічної оферти інтернет-магазину меблів Софіно.'),
            ('pidtrymka/', 'pidtrymka.html', 'Служба підтримки клієнтів — Софіно',
             'Перевірка статусу замовлення та гарантійні звернення в інтернет-магазині Софіно.'),
            ]
    for path, tpl, title, desc in info:
        render(tpl, path, title=title, desc=desc)
    render('vidguky.html', 'vidguky/', revs=revs[:120], rated=[c for c in cats.values() if c['rating']],
           title='Відгуки покупців — Софіно', desc='Відгуки покупців про меблі та матраци з інтернет-магазину Софіно.')
    render('cart.html', 'koshyk/', title='Кошик та оформлення замовлення — Софіно', desc='Оформлення замовлення.', noindex=True)
    render('thanks.html', 'dyakuyemo/', title='Дякуємо! Заявку отримано — Софіно', desc='Заявку отримано.', noindex=True)
    render('search.html', 'poshuk/', title='Пошук по каталогу — Софіно', desc='Пошук меблів у каталозі Софіно.', noindex=True)
    render('404.html', '404.html', title='Сторінку не знайдено — Софіно', desc='Сторінку не знайдено.', noindex=True, abs_root=True)

    # ---------- blog ----------
    for b in blog:
        blocks = []
        for tag, t in b['blocks']:
            t = clean(t)
            if not t: continue
            if tag == 'p' and len(t) < 90 and not t.endswith(('.', ':', '!', ';', ',')) and '•' not in t:
                tag = 'h2'
            if '•' in t:
                parts = [x.strip() for x in t.split('•')]
                if parts[0]: blocks.append(['p', parts[0]])
                blocks.append(['ul', [x for x in parts[1:] if x]])
                continue
            blocks.append([tag, t])
        b['render'] = blocks
    render('blog.html', 'blog/', blog=blog, title='Поради з вибору меблів — блог Софіно', desc='Корисні статті про вибір ліжок, матраців та меблів для дому.')
    for b in blog:
        render('article.html', f"blog/{b['slug']}/", b=b, blog=blog, title=f"{b['h1']} — блог Софіно",
               desc=(b['render'][0][1] if b['render'] and isinstance(b['render'][0][1], str) else b['h1'])[:155])

    # ---------- redirects ----------
    for old, new in REDIRECTS.items():
        render('redirect.html', old.strip('/') + '/', to=new, title='Переадресація…', desc='', noindex=True)

    # ---------- data for JS (search) ----------
    idx = [{'i': p['id'], 'n': p['name'], 'u': p['path'], 'p': p['price'], 'o': p['old'], 'c': NAMES.get(p['cat'], '')}
           for p in products.values()]
    os.makedirs(os.path.join(ROOT, 'assets/data'), exist_ok=True)
    with open(os.path.join(ROOT, 'assets/data/products.json'), 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))

    # ---------- sitemap / robots ----------
    urls = [SITE_URL + '/']
    for f in out_files:
        rel = os.path.relpath(f, ROOT).replace('index.html', '')
        if rel in ('', '404.html') or any(rel.startswith(k.strip('/') + '/') and rel == k.strip('/') + '/' for k in REDIRECTS):
            continue
        if rel.rstrip('/') in REDIRECTS or rel.startswith(('koshyk', 'dyakuyemo', 'poshuk')):
            continue
        urls.append(SITE_URL + '/' + rel)
    with open(os.path.join(ROOT, 'sitemap.xml'), 'w') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in urls:
            f.write(f'  <url><loc>{html.escape(u)}</loc></url>\n')
        f.write('</urlset>\n')
    with open(os.path.join(ROOT, 'robots.txt'), 'w') as f:
        f.write(f'User-agent: *\nDisallow: /koshyk/\nDisallow: /dyakuyemo/\nDisallow: /poshuk/\nSitemap: {SITE_URL}/sitemap.xml\n')
    open(os.path.join(ROOT, '.nojekyll'), 'w').close()

    with open(manifest, 'w') as f:
        f.write('\n'.join(out_files))
    print(f'pages: {len(out_files)}  products: {len(products)}  categories: {len(cats)}')


if __name__ == '__main__':
    main()

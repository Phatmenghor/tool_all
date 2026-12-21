"""Route inventory of the free API and the seed record counts it implies.

snapshot.py imports ``routes`` to make sure the OpenAPI document matches this list.
Running this file writes ``src/main/resources/counts.json``, which seeds the sandbox data.
"""
import json
from pathlib import Path

COUNTS_FILE = Path('src/main/resources/counts.json')
CRUD = 'GET GET:all GET:{id} POST PUT:{id} PATCH:{id} DELETE:{id}'
API_KEY_ROUTES = (
    'GET GET:all GET:{id} POST PUT:{id} PATCH:{id} DELETE:{id} '
    'POST:{id}/regenerate POST:{id}/extend POST:{id}/enable POST:{id}/disable '
    'POST:{id}/revoke POST:{id}/reset GET:{id}/usage GET:{id}/statistics'
)
AUTH_ROUTES = (
    'POST:register POST:login POST:logout POST:refresh GET:me PUT:profile PATCH:profile '
    'POST:change-password POST:forgot-password POST:reset-password'
)
FILE_ROUTES = (
    'GET:all GET GET:{id} POST:upload POST:upload-multiple GET:{id}/download DELETE:{id}'
)
SANDBOX_ROUTES = (
    'GET GET:usage GET:statistics POST:reset POST:reset/ecommerce POST:reset/movie POST:extend'
)
ECOMMERCE_ROUTES = (
    'POST:checkout POST:orders/{id}/cancel POST:coupons/validate '
    'GET:products/{id}/reviews GET:products/{id}/related GET:categories/{id}/products '
    'GET:brands/{id}/products GET:orders/{id}/items GET:carts/{id}/items'
)
MOVIE_ROUTES = (
    'GET:movies/trending GET:movies/popular GET:movies/latest GET:movies/featured '
    'GET:movies/top-rated GET:continue-watching'
)
# (route prefix, GET sub-routes)
GET_GROUPS = [
    ('ecommerce/dashboard', 'summary sales revenue top-products recent-orders low-stock'),
    ('movie/dashboard', 'summary views top-movies top-genres recent-movies top-rated'),
    ('movie/movies/{id}', 'related reviews comments ratings trailer stream'),
    ('random', 'avatar image product-image movie-poster movie-cover video trailer banner'),
]

# base path -> number of seeded records
resources = {}
# "METHOD /api/v1/path" -> base path it belongs to
routes = {}


def add(base, methods):
    """Register space separated ``VERB`` or ``VERB:tail`` items below ``base``."""
    for item in methods.split():
        verb, _, tail = item.partition(':')
        routes[f'{verb} /api/v1/{base}' + (f'/{tail}' if tail else '')] = base


def crud(group, names, counts):
    """Register the seven CRUD routes of every resource and remember its seed count."""
    for name, count in zip(names.split(), counts, strict=True):
        base = group + name
        resources[base] = count
        add(base, CRUD)


crud('', 'users roles', [100, 2])
crud(
    'ecommerce/',
    'categories brands products carts cart-items orders order-items wishlists reviews '
    'payments addresses coupons banners',
    [30, 50, 1000, 100, 300, 500, 1500, 300, 1000, 500, 150, 30, 10],
)
crud(
    'movie/',
    'movies genres countries actors directors watchlists favorites histories ratings '
    'reviews comments banners',
    [500, 20, 30, 200, 50, 300, 300, 500, 1000, 500, 1000, 10],
)
add('api-keys', API_KEY_ROUTES)
add('auth', AUTH_ROUTES)
add('files', FILE_ROUTES)
add('sandbox', SANDBOX_ROUTES)
add('ecommerce', ECOMMERCE_ROUTES)
add('movie', MOVIE_ROUTES)
for group, items in GET_GROUPS:
    add(group, ' '.join('GET:' + item for item in items.split()))
for name in 'genres countries actors directors'.split():
    add(f'movie/{name}/{{id}}', 'GET:movies')

if __name__ == '__main__':
    print(len(routes), len(resources), sum(resources.values()))
    COUNTS_FILE.write_text(json.dumps(resources, indent=2))

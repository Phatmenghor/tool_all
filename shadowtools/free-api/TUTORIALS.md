# Practice with products and movies

Start at /free-api/docs and type the resource name into Search endpoints. Choose the method and press Try API. Review the values, then press Send. A request only runs when you send it. Use invented data.

## Public data

1. **Read products.** Choose GET /ecommerce/products. The first item in a fresh sandbox is Wireless Headphones. Look for the array inside data.
2. **Page through products.** Set page to 2 and size to 5. With default sorting the IDs are 6–10. Inspect pagination.totalElements and hasNext.
3. **Read every matching row.** Select GET /ecommerce/products/all. The response has total instead of pagination. Use fields=id,name to reduce its size.
4. **Search.** Enter phone under search. Add categoryId=1, sort=price and order=desc. Remove a filter if you get an empty array.

## Work in a sandbox

5. **Create a key.** Sign in to ShadowTools. Open My API Keys, enter a name and choose seven days. Copy the secret immediately. In Playground paste it into X-API-Key. For an external app send that header from your own server. Never commit the value or put it in a URL.
6. **Create a product.** Select POST /ecommerce/products. Use the JSON below. Save the returned id. A successful creation returns 201.

```json
{"name":"Kampot tea","price":12,"stock":25,"categoryId":1,"brandId":1}
```

7. **Update a product.** Choose PATCH /ecommerce/products/{id}. Use the new ID and send `{"price":14}`. Read it back by ID. PUT replaces fields and needs the full set of required data.
8. **Delete a product.** Choose DELETE with the same ID. Confirm. A later GET by ID returns 404. Deleting a shared row hides it only in this sandbox.

## Practice identities

9. **Register.** Send POST /auth/register with username, an invented email at example.com and a unique practice password of 8–72 bytes. Never reuse a real password. The role defaults to USER.
10. **Log in.** POST /auth/login with the username and password. Keep the sandbox key and enter the returned accessToken in Practice bearer token. GET /auth/me confirms the user. Logout invalidates the session.
11. **Create a role.** Use the sandbox key without a practice bearer token. Send POST /roles with `{"name":"Editor","code":"EDITOR"}`. Save the ID. Duplicate codes are rejected.
12. **Assign it.** PATCH /users/{id} for the practice user with `{"roleId":2002}`, substituting your role ID. Assigned roles cannot be deleted. Custom roles have ordinary practice access.

## Uploads and transactions

13. **Upload an image.** Choose POST /files/upload and select a PNG or JPEG up to 5 MB. GET /files/{id}/download uses the same key and redirects to the stored image. Uploads are re-encoded as PNG.
14. **Create a cart.** POST /ecommerce/carts with `{"name":"Workshop","userId":2}`. POST /ecommerce/cart-items with the new cartId, productId 1 and quantity 1.
15. **Create an order.** POST /ecommerce/checkout with the new cartId. Use GET /ecommerce/orders/{id}/items to verify the order. No real payment occurs.
16. **Create a movie.** POST /movie/movies with the following example. The service assigns a poster and video.

```json
{"title":"River at Dawn","genreId":1,"countryId":1,"actorId":1,"directorId":1,"year":2025,"rating":4}
```

17. **Save it to a watchlist.** POST /movie/watchlists with userId 2 and the movieId returned in step 16. Fetch the list with the same key.

## Retention

18. **Extend before expiry.** POST /sandbox/extend with `{"extendDays":7}`. Read expiresAt. The deadline applies to the whole sandbox. Regular requests do not extend it.
19. **Restore samples.** POST /sandbox/reset/movie or /sandbox/reset/ecommerce clears that module. POST /sandbox/reset erases all changes, uploads and practice credentials in the selected sandbox. There is no undo. Expired data may already have been removed.

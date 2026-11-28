const assert = require('node:assert/strict')
const { after, test } = require('node:test')
const app = require('../app')
const { closeDatabase } = require('../config/database')

let server
let baseUrl

test('API routes preserve product and demo order behavior', async (t) => {
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api`

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))

  const productsResponse = await fetch(`${baseUrl}/products`)
  const products = await productsResponse.json()
  assert.equal(productsResponse.status, 200)
  assert.equal(products.length, 8)
  assert.equal(products[0].id, 1)

  const productResponse = await fetch(`${baseUrl}/products/1`)
  assert.equal(productResponse.status, 200)
  assert.equal((await productResponse.json()).name, products[0].name)

  const missingProductResponse = await fetch(`${baseUrl}/products/999`)
  assert.equal(missingProductResponse.status, 404)

  const ordersResponse = await fetch(`${baseUrl}/orders`)
  assert.equal(ordersResponse.status, 200)
  assert.deepEqual(await ordersResponse.json(), [])

  const demoOrderResponse = await fetch(`${baseUrl}/orders/123`)
  assert.equal(demoOrderResponse.status, 200)
  assert.equal((await demoOrderResponse.json()).status, 'demo_mode')

  const validOrderResponse = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: 1,
      items: [{ productId: 1, quantity: 1, price: 40 }],
      totalAmount: 40,
      paymentMethod: 'qris',
    }),
  })
  const validOrder = await validOrderResponse.json()
  assert.equal(validOrderResponse.status, 200)
  assert.equal(validOrder.success, true)
  assert.ok(Number.isInteger(validOrder.orderId))

  const invalidOrderResponse = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  assert.equal(invalidOrderResponse.status, 400)

  const unknownRouteResponse = await fetch(`${baseUrl}/unknown`)
  assert.equal(unknownRouteResponse.status, 404)
})

after(async () => {
  await closeDatabase()
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutController, OrdersController } from '../src/checkout/checkout.controller.js';
import { CheckoutError } from '../src/checkout/checkout.errors.js';
import { CheckoutService, type CheckoutPreview } from '../src/checkout/checkout.service.js';
import { CouponError } from '../src/checkout/coupon.js';
import { PricingError } from '../src/checkout/order-totals.js';
import { OrdersService } from '../src/checkout/orders.service.js';
import { DeliveryError } from '../src/delivery/delivery.plan.js';
import { InventoryError } from '../src/inventory/inventory.plan.js';
import { MoneyError } from '../src/money/money.js';
import { MockGateway } from '../src/payments/mock-gateway.js';
import { PaymentError, type PaymentErrorCode } from '../src/payments/payment.errors.js';
import { OrderPaymentController, PaymentsController, WalletController } from '../src/payments/payments.controller.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import { WalletViewService } from '../src/payments/wallet-view.service.js';
import { WalletError } from '../src/wallet/wallet.plan.js';
import { createAuthHarness, EVIL_ORIGIN, ORIGIN, seedUser, signIn, type Harness } from './auth-harness.js';

const V1 = 'cvariantaaaaaaaaaaaaaaaaa';
const ADDRESS = 'caddressaaaaaaaaaaaaaaaa';
const ORDER = 'corderaaaaaaaaaaaaaaaaaaa';
const PAYMENT = 'cpaymentaaaaaaaaaaaaaaaa';
const AUTHORITY = 'A'.repeat(43);
const KEY = '3f2b8c1e-5a4d-4e8f-9b6a-1c2d3e4f5a6b';
const SIGNATURE = 'a'.repeat(64);

const PREVIEW_BODY = { addressId: ADDRESS, delivery: { date: '2026-12-20', slot: 'MORNING' }, paymentMethod: 'WALLET', currency: 'EUR' };
const CHECKOUT_BODY = { ...PREVIEW_BODY, expectedTotalUsd: '45.00' };
const TOPUP_BODY = { amount: '92', currency: 'EUR' };
const CALLBACK_BODY = { authority: AUTHORITY, status: 'OK', signature: SIGNATURE };
const withKey = { 'Idempotency-Key': KEY };

const PREVIEW: CheckoutPreview = {
  rate: { code: 'EUR', rate: '0.92', fractionDigits: 2, at: new Date('2026-12-12T10:00:00.000Z') },
  lines: [
    {
      variantId: V1,
      quantity: 2,
      unitPriceUsdCents: 2000n,
      lineTotalUsdCents: 4000n,
      available: 5,
      purchasable: true,
      snapshot: {
        productId: 'cproductaaaaaaaaaaaaaaaa',
        productSlug: 'p',
        productNameEn: 'Product',
        productNameFa: 'محصول',
        imageUrl: 'https://cdn.test/p.png',
        colorNameEn: 'Black',
        colorNameFa: 'مشکی',
        colorHex: '#000000',
        sellerSlug: 'nuvora',
        sellerNameEn: 'Nuvora',
        sellerNameFa: 'نووورا',
      },
    },
  ],
  totals: { subtotalUsdCents: 4000n, shippingUsdCents: 500n, discountUsdCents: 0n, totalUsdCents: 4500n },
  coupon: null,
  couponError: null,
  freeShippingApplied: false,
  walletAvailableUsdCents: 1000n,
  split: { walletUsdCents: 1000n, gatewayUsdCents: 3500n },
  problems: [],
  canCheckout: true,
};

const STARTED = {
  paymentId: PAYMENT,
  redirectUrl: 'https://bank.test/en/abc',
  expiresAt: new Date('2026-12-12T12:00:00.000Z'),
  amountUsdCents: 10_000n,
  originalAmountMinor: 9200n,
  originalCurrency: 'EUR',
  fractionDigits: 2,
};
const ORDER_VIEW = { id: ORDER, status: 'PENDING_PAYMENT', nextAction: 'PAY' };

function createMocks() {
  return {
    checkout: {
      preview: vi.fn().mockResolvedValue(PREVIEW),
      createOrder: vi.fn().mockResolvedValue({ orderId: ORDER, replayed: false }),
      listDeliverySlots: vi.fn().mockResolvedValue([{ date: '2026-12-13', slots: [] }]),
    },
    orders: {
      get: vi.fn().mockResolvedValue(ORDER_VIEW),
      list: vi.fn().mockResolvedValue({ data: [ORDER_VIEW], meta: { total: 1, page: 1, pageSize: 20 } }),
      attention: vi.fn().mockResolvedValue({ pending: [], expired: [] }),
    },
    payments: {
      startOrderPayment: vi.fn().mockResolvedValue(STARTED),
      startTopUp: vi.fn().mockResolvedValue(STARTED),
      cancelOrder: vi.fn().mockResolvedValue({ outcome: 'APPLIED' }),
      handleCallback: vi.fn().mockResolvedValue({ outcome: 'APPLIED', status: 'SUCCEEDED', purpose: 'ORDER', orderId: ORDER, leaked: 'must not appear' }),
    },
    views: {
      summary: vi.fn().mockResolvedValue({ balance: { usd: '10.00', display: '10.00' } }),
      transactions: vi.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, pageSize: 20 } }),
      topUp: vi.fn().mockResolvedValue({ id: PAYMENT, status: 'PROCESSING' }),
    },
    mock: { decide: vi.fn().mockResolvedValue({ authority: AUTHORITY, status: 'OK', signature: SIGNATURE }) },
  };
}
type Mocks = ReturnType<typeof createMocks>;
const allMocks = (mocks: Mocks) => Object.values(mocks).flatMap((group) => Object.values(group));

/** Every number found in a value, with its path. Money must never show up in this list. */
function numbersIn(value: unknown, path = '$'): string[] {
  if (typeof value === 'number') return [path];
  if (Array.isArray(value)) return value.flatMap((item, index) => numbersIn(item, `${path}[${index}]`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => numbersIn(item, `${path}.${key}`));
  return [];
}

describe('Checkout, payments and wallet over HTTP (e2e)', () => {
  let h: Harness;
  let mocks: Mocks;
  let sessions: Map<string, { user: Awaited<ReturnType<typeof seedUser>>; cookie: string }>;

  beforeEach(async () => {
    mocks = createMocks();
    sessions = new Map();
    h = await createAuthHarness({
      controllers: [CheckoutController, OrdersController, OrderPaymentController, PaymentsController, WalletController],
      providers: [
        { provide: CheckoutService, useValue: mocks.checkout },
        { provide: OrdersService, useValue: mocks.orders },
        { provide: PaymentsService, useValue: mocks.payments },
        { provide: WalletViewService, useValue: mocks.views },
        { provide: MockGateway, useValue: mocks.mock },
      ],
    });
  });

  afterEach(async () => {
    await h.close();
  });

  /** One account per email in a test: calling this again returns the same signed-in person. */
  async function login(email = 'a@example.com') {
    const existing = sessions.get(email);
    if (existing) return existing;

    const user = await seedUser(h.db, { email });
    const session = { user, cookie: await signIn(h, email) };
    sessions.set(email, session);
    return session;
  }
  const notCalled = (...fns: unknown[]) => {
    for (const fn of fns) expect(fn).not.toHaveBeenCalled();
  };

  describe('authentication (deny by default)', () => {
    const PROTECTED = [
      ['post', '/checkout/preview', PREVIEW_BODY],
      ['post', '/checkout/orders', CHECKOUT_BODY],
      ['get', '/checkout/delivery-slots', undefined],
      ['get', '/orders', undefined],
      ['get', `/orders/${ORDER}`, undefined],
      ['post', `/orders/${ORDER}/pay`, undefined],
      ['post', `/orders/${ORDER}/cancel`, undefined],
      ['get', '/wallet', undefined],
      ['get', '/wallet/transactions', undefined],
      ['post', '/wallet/top-ups', TOPUP_BODY],
      ['get', `/wallet/top-ups/${PAYMENT}`, undefined],
      ['get', '/orders/attention', undefined],
    ] as const;

    it.each(PROTECTED)('requires a session for %s %s', async (method, path, body) => {
      const res = await h[method](path, { body, headers: withKey });

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
      notCalled(...allMocks(mocks));
    });

    it('lets only the gateway callback and the mock decision in without a session', async () => {
      expect((await h.post('/payments/callback', { body: CALLBACK_BODY })).status).toBe(200);
      expect((await h.post(`/payments/mock/${AUTHORITY}/decision`, { body: { result: 'SUCCESS' } })).status).toBe(200);
    });
  });

  describe('CSRF', () => {
    const WRITES = [
      ['/checkout/preview', PREVIEW_BODY],
      ['/checkout/orders', CHECKOUT_BODY],
      [`/orders/${ORDER}/pay`, undefined],
      [`/orders/${ORDER}/cancel`, undefined],
      ['/wallet/top-ups', TOPUP_BODY],
    ] as const;

    it.each(WRITES)('refuses %s without the header or from another origin', async (path, body) => {
      const { cookie } = await login();

      const noHeader = await h.post(path, { cookie, body, csrf: false, headers: withKey });
      const foreign = await h.post(path, { cookie, body, origin: EVIL_ORIGIN, headers: withKey });

      expect(noHeader.status).toBe(403);
      expect(noHeader.body.code).toBe('CSRF_HEADER_MISSING');
      expect(foreign.status).toBe(403);
      expect(foreign.body.code).toBe('CSRF_ORIGIN_REJECTED');
      notCalled(...allMocks(mocks));
    });

    it('does not ask reads for the header', async () => {
      const { cookie } = await login();

      expect((await h.get('/wallet', { cookie, csrf: false, origin: null })).status).toBe(200);
    });

    it('exempts only the signed gateway callback: a bank sends no CSRF header and no Origin', async () => {
      const bank = await h.post('/payments/callback', { body: CALLBACK_BODY, csrf: false, origin: null });
      const foreign = await h.post('/payments/callback', { body: CALLBACK_BODY, csrf: false, origin: EVIL_ORIGIN });

      expect(bank.status).toBe(200);
      expect(foreign.status).toBe(200);
      expect(mocks.payments.handleCallback).toHaveBeenCalledTimes(2);
    });

    it('still protects the mock bank decision, which is called from the storefront', async () => {
      const res = await h.post(`/payments/mock/${AUTHORITY}/decision`, { body: { result: 'SUCCESS' }, csrf: false });

      expect(res.status).toBe(403);
      notCalled(mocks.mock.decide);
    });
  });

  describe('gateway callback', () => {
    it('answers with only the status, purpose and order, and passes exactly what was sent', async () => {
      const res = await h.post('/payments/callback', { body: CALLBACK_BODY });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { status: 'SUCCEEDED', purpose: 'ORDER', orderId: ORDER } });
      expect(mocks.payments.handleCallback).toHaveBeenCalledWith(CALLBACK_BODY);
    });

    it.each([
      ['a missing signature', { authority: AUTHORITY, status: 'OK' }],
      ['a signature that is not hex', { ...CALLBACK_BODY, signature: 'z'.repeat(64) }],
      ['a short signature', { ...CALLBACK_BODY, signature: 'a'.repeat(63) }],
      ['an upper-case signature', { ...CALLBACK_BODY, signature: 'A'.repeat(64) }],
      ['a short reference', { ...CALLBACK_BODY, authority: 'abc' }],
      ['a reference with illegal characters', { ...CALLBACK_BODY, authority: `${'a'.repeat(30)}/../..` }],
      ['an unknown status', { ...CALLBACK_BODY, status: 'PAID' }],
      ['an extra field', { ...CALLBACK_BODY, amount: '1.00' }],
    ])('rejects %s', async (_label, body) => {
      const res = await h.post('/payments/callback', { body });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      notCalled(mocks.payments.handleCallback);
    });

    it.each<[PaymentErrorCode, number]>([
      ['CALLBACK_SIGNATURE_INVALID', 400],
      ['PAYMENT_NOT_FOUND', 404],
      ['GATEWAY_UNAVAILABLE', 502],
      ['PAYMENT_STATE_CONFLICT', 409],
    ])('answers %s with %d', async (code, status) => {
      mocks.payments.handleCallback.mockRejectedValue(new PaymentError(code, 'message'));

      const res = await h.post('/payments/callback', { body: CALLBACK_BODY });

      expect(res.status).toBe(status);
      expect(res.body.code).toBe(code);
    });

    it('rate limits per IP at 60 a minute', async () => {
      for (let count = 0; count < 60; count += 1) expect((await h.post('/payments/callback', { body: CALLBACK_BODY })).status).toBe(200);

      const blocked = await h.post('/payments/callback', { body: CALLBACK_BODY });

      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('mock bank decision', () => {
    it('passes the reference and choice, and returns the signed callback payload', async () => {
      const res = await h.post(`/payments/mock/${AUTHORITY}/decision`, { body: { result: 'CANCEL' } });

      expect(res.body).toEqual({ data: { authority: AUTHORITY, status: 'OK', signature: SIGNATURE } });
      expect(mocks.mock.decide).toHaveBeenCalledWith(AUTHORITY, 'CANCEL');
    });

    it.each([[{ result: 'MAYBE' }], [{}], [{ result: 'SUCCESS', amount: '1' }]])('rejects the body %j', async (body) => {
      expect((await h.post(`/payments/mock/${AUTHORITY}/decision`, { body })).status).toBe(400);
      notCalled(mocks.mock.decide);
    });

    it('rejects a malformed reference, and is hidden (404) when the gateway is off', async () => {
      expect((await h.post('/payments/mock/short/decision', { body: { result: 'SUCCESS' } })).status).toBe(400);

      mocks.mock.decide.mockRejectedValue(new PaymentError('MOCK_DISABLED', 'Not found'));
      const off = await h.post(`/payments/mock/${AUTHORITY}/decision`, { body: { result: 'SUCCESS' } });
      expect(off.status).toBe(404);
      expect(off.body.code).toBe('MOCK_DISABLED');
    });
  });

  describe('Idempotency-Key', () => {
    it('is required, and refused when malformed, before anything happens', async () => {
      const { cookie } = await login();

      const missing = await h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY });
      expect(missing.status).toBe(400);
      expect(missing.body.code).toBe('VALIDATION_ERROR');
      expect(missing.body.details.map((issue: { field: string }) => issue.field)).toContain('idempotency-key');

      for (const bad of ['short', 'has space in the key', 'x'.repeat(65), 'key/with/slashes', 'key;with;semicolons', 'key,with,commas']) {
        expect((await h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY, headers: { 'Idempotency-Key': bad } })).status, bad).toBe(400);
      }
      notCalled(mocks.checkout.createOrder);
    });

    it('is handed to the service with the session user and the validated body', async () => {
      const { user, cookie } = await login();

      const res = await h.post('/checkout/orders', { cookie, body: { ...CHECKOUT_BODY, couponCode: ' nuvo10 ' }, headers: withKey });

      expect(res.status).toBe(201);
      expect(mocks.checkout.createOrder).toHaveBeenCalledWith(user.id, KEY, { ...CHECKOUT_BODY, couponCode: 'nuvo10' });
      expect(res.body).toEqual({ data: ORDER_VIEW });
    });

    it('answers 201 for a new order and 200 when the key was already used', async () => {
      const { cookie } = await login();
      mocks.checkout.createOrder.mockResolvedValueOnce({ orderId: ORDER, replayed: false }).mockResolvedValueOnce({ orderId: ORDER, replayed: true });

      const first = await h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY, headers: withKey });
      const second = await h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY, headers: withKey });

      expect([first.status, second.status]).toEqual([201, 200]);
      expect(first.body).toEqual(second.body);
    });
  });

  describe('input validation', () => {
    it.each<[string, Record<string, unknown>]>([
      ['a missing address', { addressId: undefined }],
      ['a missing delivery choice', { delivery: undefined }],
      ['a missing expected total', { expectedTotalUsd: undefined }],
      ['an expected total sent as a number', { expectedTotalUsd: 45 }],
      ['an expected total with an exponent', { expectedTotalUsd: '1e3' }],
      ['a negative expected total', { expectedTotalUsd: '-45.00' }],
      ['an unknown payment method', { paymentMethod: 'CASH' }],
      ['an unsupported currency', { currency: 'XYZ' }],
      ['a malformed address id', { addressId: "x'; DROP TABLE" }],
      ['an overlong delivery date', { delivery: { date: 'x'.repeat(11), slot: 'MORNING' } }],
      ['an extra delivery field', { delivery: { date: '2026-12-20', slot: 'MORNING', price: 0 } }],
      ['a coupon that is too long', { couponCode: 'X'.repeat(33) }],
      ['a client-chosen total', { total: '1.00' }],
      ['a client-chosen user', { userId: 'cvictimaaaaaaaaaaaaaaaaa' }],
    ])('refuses an order with %s', async (_label, change) => {
      const { cookie } = await login();

      const res = await h.post('/checkout/orders', { cookie, body: { ...CHECKOUT_BODY, ...change }, headers: withKey });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      notCalled(mocks.checkout.createOrder);
    });

    it('lets a preview leave the address and delivery open, and defaults to the gateway', async () => {
      const { user, cookie } = await login();

      const res = await h.post('/checkout/preview', { cookie, body: { currency: 'USD' } });

      expect(res.status).toBe(200);
      expect(mocks.checkout.preview).toHaveBeenCalledWith(user.id, { paymentMethod: 'GATEWAY', currency: 'USD' });
    });

    it.each([
      ['an amount sent as a number', { amount: 100, currency: 'EUR' }],
      ['an amount with an exponent', { amount: '1e3', currency: 'EUR' }],
      ['a negative amount', { amount: '-5', currency: 'EUR' }],
      ['an empty amount', { amount: '', currency: 'EUR' }],
      ['an amount with a leading zero', { amount: '0100', currency: 'EUR' }],
      ['an amount with spaces', { amount: ' 5', currency: 'EUR' }],
      ['an amount in a list', { amount: ['5'], currency: 'EUR' }],
      ['an unsupported currency', { amount: '5', currency: 'XYZ' }],
      ['a missing currency', { amount: '5' }],
      ['a client-chosen user', { ...TOPUP_BODY, userId: 'cvictimaaaaaaaaaaaaaaaaa' }],
      ['a client-chosen rate', { ...TOPUP_BODY, rate: '1' }],
    ])('refuses a top-up with %s', async (_label, body) => {
      const { cookie } = await login();

      const res = await h.post('/wallet/top-ups', { cookie, body });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      notCalled(mocks.payments.startTopUp);
    });

    it.each([
      ['/orders?page=0'],
      ['/orders?pageSize=51'],
      ['/orders?pageSize=abc'],
      ['/orders?userId=cvictimaaaaaaaaaaaaaaaaa'],
      ['/wallet?currency=XYZ'],
      ['/wallet?userId=cvictimaaaaaaaaaaaaaaaaa'],
      ['/wallet/transactions?pageSize=0'],
      ['/wallet/transactions?currency=XYZ'],
    ])('refuses the query %s', async (path) => {
      const { cookie } = await login();

      expect((await h.get(path, { cookie })).status).toBe(400);
      notCalled(...allMocks(mocks));
    });

    it('refuses malformed ids in the path', async () => {
      const { cookie } = await login();

      expect((await h.get('/orders/not-an-id', { cookie })).status).toBe(400);
      expect((await h.post('/orders/not-an-id/pay', { cookie })).status).toBe(400);
      expect((await h.post('/orders/..%2F..%2Fetc/cancel', { cookie })).status).toBe(400);
      expect((await h.get('/wallet/top-ups/not-an-id', { cookie })).status).toBe(400);
      notCalled(...allMocks(mocks));
    });
  });

  describe('ownership', () => {
    it('always uses the signed-in person, never one named by the client', async () => {
      const a = await login('a@example.com');
      const b = await login('b@example.com');

      await h.get('/wallet', { cookie: a.cookie });
      await h.get('/wallet', { cookie: b.cookie });
      await h.post(`/orders/${ORDER}/pay`, { cookie: a.cookie });
      await h.post(`/orders/${ORDER}/cancel`, { cookie: b.cookie });
      await h.get(`/orders/${ORDER}`, { cookie: b.cookie });

      expect(mocks.views.summary.mock.calls.map((call) => call[0])).toEqual([a.user.id, b.user.id]);
      expect(mocks.payments.startOrderPayment).toHaveBeenCalledWith(a.user.id, ORDER, 'en');
      expect(mocks.payments.cancelOrder).toHaveBeenCalledWith(b.user.id, ORDER);
      expect(mocks.orders.get).toHaveBeenCalledWith(b.user.id, ORDER, 'en');
    });

    it('shows someone else\'s order exactly like a missing one', async () => {
      const { cookie } = await login();
      mocks.orders.get.mockRejectedValue(new CheckoutError('ORDER_NOT_FOUND', 'Order not found'));

      const res = await h.get(`/orders/${ORDER}`, { cookie });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('ORDER_NOT_FOUND');
    });
  });

  describe('errors', () => {
    const create = async (error: unknown) => {
      const { cookie } = await login();
      mocks.checkout.createOrder.mockRejectedValue(error);
      return h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY, headers: withKey });
    };

    it.each<[string, Error, number, string]>([
      ['a changed price', new CheckoutError('PRICE_CHANGED', 'm', { expectedTotalUsd: '45.00', currentTotalUsd: '4600' }), 409, 'PRICE_CHANGED'],
      ['an empty cart', new CheckoutError('CART_EMPTY', 'm'), 409, 'CART_EMPTY'],
      ['a missing address', new CheckoutError('ADDRESS_NOT_FOUND', 'm'), 404, 'ADDRESS_NOT_FOUND'],
      ['a reused key', new CheckoutError('IDEMPOTENCY_KEY_REUSED', 'm'), 409, 'IDEMPOTENCY_KEY_REUSED'],
      ['a sold-out item', new InventoryError('OUT_OF_STOCK', 'm', V1, 2), 409, 'OUT_OF_STOCK'],
      ['bad items', new InventoryError('INVALID_ITEMS', 'm'), 400, 'INVALID_ITEMS'],
      ['a full delivery slot', new DeliveryError('SLOT_FULL', 'm'), 409, 'SLOT_FULL'],
      ['a delivery day out of range', new DeliveryError('DATE_OUT_OF_RANGE', 'm'), 400, 'DATE_OUT_OF_RANGE'],
      ['too little in the wallet', new WalletError('INSUFFICIENT_FUNDS', 'm'), 409, 'INSUFFICIENT_FUNDS'],
      ['an invalid coupon', new CouponError('COUPON_INVALID', 'm'), 400, 'COUPON_INVALID'],
      ['an expired coupon', new CouponError('COUPON_EXPIRED', 'm'), 400, 'COUPON_EXPIRED'],
      ['no usable exchange rate', new MoneyError('RATE_UNAVAILABLE', 'm'), 503, 'RATE_UNAVAILABLE'],
    ])('presents %s', async (_label, error, status, code) => {
      const res = await create(error);

      expect(res.status).toBe(status);
      expect(res.body).toMatchObject({ statusCode: status, code, path: '/api/checkout/orders' });
    });

    it('says which line ran out and how much is left, and what the price became', async () => {
      expect((await create(new InventoryError('OUT_OF_STOCK', 'm', V1, 2))).body.details).toEqual({ variantId: V1, available: 2 });
      expect((await create(new CheckoutError('PRICE_CHANGED', 'm', { currentTotalUsd: '4600' }))).body.details).toEqual({ currentTotalUsd: '4600' });
    });

    it('never leaks internal details of a corrupt-data or unexpected failure', async () => {
      for (const error of [new PricingError('PRICE_INVALID', 'row 42 has price 1.005'), new Error('password is hunter2')]) {
        const res = await create(error);

        expect(res.status).toBe(500);
        expect(res.body.code).toBe('INTERNAL_SERVER_ERROR');
        expect(JSON.stringify(res.body)).not.toMatch(/hunter2|row 42|1\.005/);
      }
    });

    it.each<[PaymentErrorCode, number]>([
      ['ORDER_NOT_PAYABLE', 409],
      ['ORDER_EXPIRED', 409],
      ['NOTHING_TO_PAY', 409],
      ['PAYMENT_IN_PROGRESS', 409],
      ['GATEWAY_UNAVAILABLE', 502],
    ])('presents the payment start error %s as %d', async (code, status) => {
      const { cookie } = await login();
      mocks.payments.startOrderPayment.mockRejectedValue(new PaymentError(code, 'message'));

      const res = await h.post(`/orders/${ORDER}/pay`, { cookie });

      expect(res.status).toBe(status);
      expect(res.body.code).toBe(code);
    });

    it('presents cancel and top-up errors', async () => {
      const { cookie } = await login();
      mocks.payments.cancelOrder.mockRejectedValue(new PaymentError('PAYMENT_IN_PROGRESS', 'm'));
      mocks.payments.startTopUp
        .mockRejectedValueOnce(new MoneyError('AMOUNT_TOO_LOW', 'm'))
        .mockRejectedValueOnce(new MoneyError('AMOUNT_TOO_HIGH', 'm'))
        .mockRejectedValueOnce(new MoneyError('AMOUNT_TOO_PRECISE', 'm'))
        .mockRejectedValueOnce(new PaymentError('TOO_MANY_PENDING_PAYMENTS', 'm'));

      expect((await h.post(`/orders/${ORDER}/cancel`, { cookie })).status).toBe(409);
      const statuses = [];
      for (let attempt = 0; attempt < 4; attempt += 1) statuses.push((await h.post('/wallet/top-ups', { cookie, body: TOPUP_BODY })).status);
      expect(statuses).toEqual([400, 400, 400, 429]);
    });
  });

  describe('responses', () => {
    it('never sends money as a number, and converts with the rate of the answer', async () => {
      const { cookie } = await login();

      const res = await h.post('/checkout/preview', { cookie, body: PREVIEW_BODY });

      expect(res.status).toBe(200);
      const { data } = res.body;
      expect(data.totals).toEqual({
        subtotal: { usd: '40.00', display: '36.80' },
        shipping: { usd: '5.00', display: '4.60' },
        discount: { usd: '0.00', display: '0.00' },
        total: { usd: '45.00', display: '41.40' },
      });
      expect(data.payment).toEqual({ wallet: { usd: '10.00', display: '9.20' }, gateway: { usd: '35.00', display: '32.20' } });
      expect(data.lines[0]).toMatchObject({ unitPrice: { usd: '20.00', display: '18.40' }, lineTotal: { usd: '40.00', display: '36.80' }, quantity: 2 });
      for (const money of [data.totals, data.payment, data.wallet, data.lines[0].unitPrice, data.lines[0].lineTotal]) {
        expect(numbersIn(money)).toEqual([]);
      }
      expect(data.canCheckout).toBe(true);
    });

    it('localises names from Accept-Language', async () => {
      const { cookie } = await login();

      const en = await h.post('/checkout/preview', { cookie, body: PREVIEW_BODY });
      const fa = await h.post('/checkout/preview', { cookie, body: PREVIEW_BODY, lang: 'fa' });

      expect(en.body.data.lines[0].product.name).toBe('Product');
      expect(fa.body.data.lines[0].product.name).toBe('محصول');
      expect(fa.body.data.lines[0].seller.name).toBe('نووورا');
    });

    it('returns payment links with exact decimal strings, 200 for pay and 201 for a new top-up', async () => {
      const { user, cookie } = await login();

      const pay = await h.post(`/orders/${ORDER}/pay`, { cookie });
      const topUp = await h.post('/wallet/top-ups', { cookie, body: TOPUP_BODY });

      const view = { paymentId: PAYMENT, redirectUrl: 'https://bank.test/en/abc', expiresAt: '2026-12-12T12:00:00.000Z', amountUsd: '100.00', original: { amount: '92.00', currency: 'EUR' } };
      expect(pay.status).toBe(200);
      expect(pay.body).toEqual({ data: view });
      expect(topUp.status).toBe(201);
      expect(topUp.body).toEqual({ data: view });
      expect(mocks.payments.startTopUp).toHaveBeenCalledWith(user.id, TOPUP_BODY, 'en');
    });

    it('passes pagination, currency and language through to the right place', async () => {
      const { user, cookie } = await login();

      await h.get('/orders', { cookie });
      await h.get('/orders?page=2&pageSize=5', { cookie, lang: 'fa' });
      await h.get('/wallet', { cookie });
      await h.get('/wallet?currency=EUR', { cookie });
      await h.get('/wallet/transactions', { cookie });
      await h.get(`/wallet/top-ups/${PAYMENT}?currency=IRR`, { cookie });

      expect(mocks.orders.list.mock.calls).toEqual([[user.id, 1, 20, 'en'], [user.id, 2, 5, 'fa']]);
      expect(mocks.views.summary.mock.calls).toEqual([[user.id, 'USD'], [user.id, 'EUR']]);
      expect(mocks.views.transactions).toHaveBeenCalledWith(user.id, 'USD', 1, 20);
      expect(mocks.views.topUp).toHaveBeenCalledWith(user.id, PAYMENT, 'IRR');
    });

    it('lists delivery days', async () => {
      const { cookie } = await login();

      expect((await h.get('/checkout/delivery-slots', { cookie })).body).toEqual({ data: [{ date: '2026-12-13', slots: [] }] });
    });

    it('serves /orders/attention as its own route, not as an order id', async () => {
      const { user, cookie } = await login();

      const res = await h.get('/orders/attention', { cookie });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { pending: [], expired: [] } });
      expect(mocks.orders.attention).toHaveBeenCalledWith(user.id);
      expect(mocks.orders.get).not.toHaveBeenCalled();
    });
  });

  describe('headers and limits', () => {
    it('never lets personal or financial answers be cached', async () => {
      const { cookie } = await login();

      const responses = [
        await h.get('/checkout/delivery-slots', { cookie }),
        await h.get('/orders', { cookie }),
        await h.get(`/orders/${ORDER}`, { cookie }),
        await h.get('/wallet', { cookie }),
        await h.get('/wallet/transactions', { cookie }),
        await h.post('/payments/callback', { body: CALLBACK_BODY }),
        await h.post(`/payments/mock/${AUTHORITY}/decision`, { body: { result: 'SUCCESS' } }),
        await h.get('/orders', {}),
      ];

      for (const res of responses) expect(res.headers['cache-control']).toBe('no-store');
    });

    it('lets a browser on the trusted origin send the idempotency key (preflight)', async () => {
      const res = await h
        .raw()
        .options('/api/checkout/orders')
        .set('Origin', ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'content-type,x-csrf-protection,idempotency-key');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-headers']).toMatch(/idempotency-key/i);
    });

    it('limits placing orders to 10 a minute and starting payments to 10 a minute', async () => {
      const { cookie } = await login();

      for (let count = 0; count < 10; count += 1) expect((await h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY, headers: withKey })).status).toBe(201);
      const blockedOrder = await h.post('/checkout/orders', { cookie, body: CHECKOUT_BODY, headers: withKey });

      for (let count = 0; count < 10; count += 1) expect((await h.post(`/orders/${ORDER}/pay`, { cookie })).status).toBe(200);
      const blockedPay = await h.post(`/orders/${ORDER}/pay`, { cookie });

      expect(blockedOrder.status).toBe(429);
      expect(blockedOrder.body.code).toBe('TOO_MANY_REQUESTS');
      expect(blockedPay.status).toBe(429);
    });
  });
});
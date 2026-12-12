import { PaymentGateway, type GatewayStartInput, type GatewayStartResult, type GatewayVerifyResult } from '../src/payments/gateway.js';

const PENDING: GatewayVerifyResult = { status: 'PENDING', amountMinor: null, currency: null, gatewayRef: null };

/** A gateway whose answers a test decides, to reach states a real bank rarely produces. */
export class ScriptedGateway extends PaymentGateway {
  readonly name = 'scripted';
  failStart = false;
  verifyThrows = false;
  /** Authorities whose verification fails, while every other payment is answered normally. */
  readonly throwFor = new Set<string>();
  startCalls = 0;
  verifyCalls = 0;
  private readonly scripts = new Map<string, GatewayVerifyResult>();

  script(authority: string, result: GatewayVerifyResult): void {
    this.scripts.set(authority, result);
  }

  start(input: GatewayStartInput): Promise<GatewayStartResult> {
    this.startCalls += 1;
    if (this.failStart) return Promise.reject(new Error('the bank is down'));
    return Promise.resolve({ gatewayRef: `ref-${input.authority.slice(0, 8)}` });
  }

  verify(authority: string): Promise<GatewayVerifyResult> {
    this.verifyCalls += 1;
    if (this.verifyThrows) return Promise.reject(new Error('the bank is down'));
    if (this.verifyThrows || this.throwFor.has(authority)) return Promise.reject(new Error('the bank is down'));
    return Promise.resolve(this.scripts.get(authority) ?? PENDING);
  }

  paymentUrl(authority: string, locale: string): string {
    return `https://bank.test/${locale}/${authority}`;
  }
}
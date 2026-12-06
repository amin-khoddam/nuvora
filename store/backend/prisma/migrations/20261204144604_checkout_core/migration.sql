-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING_PAYMENT', 'PAYMENT_PROCESSING', 'PAID', 'PAYMENT_FAILED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('ORDER', 'WALLET_TOPUP');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'CONFIRMED', 'RELEASED');

-- CreateEnum
CREATE TYPE "WalletTransactionType" AS ENUM ('TOPUP_CREDIT', 'ORDER_HOLD', 'ORDER_CAPTURE', 'ORDER_RELEASE', 'ORDER_REFUND');

-- CreateEnum
CREATE TYPE "DeliverySlot" AS ENUM ('MORNING', 'EVENING');

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "reservedQty" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Wallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "balance" BIGINT NOT NULL DEFAULT 0,
    "heldBalance" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "type" "WalletTransactionType" NOT NULL,
    "amountUsdCents" BIGINT NOT NULL,
    "balanceAfter" BIGINT NOT NULL,
    "heldAfter" BIGINT NOT NULL,
    "originalAmountMinor" BIGINT,
    "originalCurrency" VARCHAR(3),
    "fxRate" DECIMAL(20,6),
    "fxRateAt" TIMESTAMP(3),
    "orderId" TEXT,
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "percentOff" INTEGER NOT NULL,
    "maxDiscountUsdCents" BIGINT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliverySlotCapacity" (
    "date" DATE NOT NULL,
    "slot" "DeliverySlot" NOT NULL,
    "capacity" INTEGER,
    "booked" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DeliverySlotCapacity_pkey" PRIMARY KEY ("date","slot")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "idempotencyKey" VARCHAR(64) NOT NULL,
    "displayCurrency" VARCHAR(3) NOT NULL,
    "fxRate" DECIMAL(20,6) NOT NULL,
    "fxRateAt" TIMESTAMP(3) NOT NULL,
    "subtotalUsdCents" BIGINT NOT NULL,
    "shippingUsdCents" BIGINT NOT NULL,
    "discountUsdCents" BIGINT NOT NULL,
    "totalUsdCents" BIGINT NOT NULL,
    "walletUsdCents" BIGINT NOT NULL,
    "gatewayUsdCents" BIGINT NOT NULL,
    "couponCode" VARCHAR(32),
    "couponPercent" INTEGER,
    "sourceAddressId" TEXT,
    "shipLabel" VARCHAR(50) NOT NULL,
    "shipFirstName" VARCHAR(100) NOT NULL,
    "shipLastName" VARCHAR(100) NOT NULL,
    "shipPhone" VARCHAR(20) NOT NULL,
    "shipCountry" VARCHAR(2) NOT NULL,
    "shipRegion" VARCHAR(100) NOT NULL,
    "shipCity" VARCHAR(100) NOT NULL,
    "shipStreet" VARCHAR(300) NOT NULL,
    "shipPostalCode" VARCHAR(20),
    "shipPlate" VARCHAR(20),
    "shipUnit" VARCHAR(20),
    "deliveryDate" DATE NOT NULL,
    "deliverySlot" "DeliverySlot" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "variantId" TEXT,
    "productId" TEXT NOT NULL,
    "productSlug" TEXT NOT NULL,
    "productNameEn" TEXT NOT NULL,
    "productNameFa" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "colorNameEn" TEXT NOT NULL,
    "colorNameFa" TEXT NOT NULL,
    "colorHex" VARCHAR(7) NOT NULL,
    "sellerSlug" TEXT NOT NULL,
    "sellerNameEn" TEXT NOT NULL,
    "sellerNameFa" TEXT NOT NULL,
    "unitPriceUsdCents" BIGINT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotalUsdCents" BIGINT NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "PaymentPurpose" NOT NULL,
    "orderId" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "provider" VARCHAR(20) NOT NULL,
    "amountUsdCents" BIGINT NOT NULL,
    "originalAmountMinor" BIGINT NOT NULL,
    "originalCurrency" VARCHAR(3) NOT NULL,
    "fxRate" DECIMAL(20,6) NOT NULL,
    "fxRateAt" TIMESTAMP(3) NOT NULL,
    "authority" VARCHAR(64) NOT NULL,
    "gatewayRef" VARCHAR(64),
    "verifiedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "payloadHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockReservation" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryReservation" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "slot" "DeliverySlot" NOT NULL,
    "counted" BOOLEAN NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_userId_key" ON "Wallet"("userId");

-- CreateIndex
CREATE INDEX "WalletTransaction_walletId_createdAt_idx" ON "WalletTransaction"("walletId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "WalletTransaction_orderId_idx" ON "WalletTransaction"("orderId");

-- CreateIndex
CREATE INDEX "WalletTransaction_paymentId_idx" ON "WalletTransaction"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");

-- CreateIndex
CREATE INDEX "Order_userId_createdAt_idx" ON "Order"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Order_status_expiresAt_idx" ON "Order"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_userId_idempotencyKey_key" ON "Order"("userId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "OrderItem_variantId_idx" ON "OrderItem"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_authority_key" ON "Payment"("authority");

-- CreateIndex
CREATE INDEX "Payment_userId_createdAt_idx" ON "Payment"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Payment_orderId_idx" ON "Payment"("orderId");

-- CreateIndex
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentEvent_paymentId_createdAt_idx" ON "PaymentEvent"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "StockReservation_status_expiresAt_idx" ON "StockReservation"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "StockReservation_variantId_idx" ON "StockReservation"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "StockReservation_orderId_variantId_key" ON "StockReservation"("orderId", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryReservation_orderId_key" ON "DeliveryReservation"("orderId");

-- CreateIndex
CREATE INDEX "DeliveryReservation_status_expiresAt_idx" ON "DeliveryReservation"("status", "expiresAt");

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryReservation" ADD CONSTRAINT "DeliveryReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* ---------------------------------------------------------------------------
   1) CHECK constraints
   --------------------------------------------------------------------------- */

ALTER TABLE "ProductVariant"
    ADD CONSTRAINT "ProductVariant_reserved_chk" CHECK ("reservedQty" >= 0 AND "reservedQty" <= "stock");

ALTER TABLE "Wallet"
    ADD CONSTRAINT "Wallet_balance_chk" CHECK ("balance" >= 0),
  ADD CONSTRAINT "Wallet_held_chk" CHECK ("heldBalance" >= 0 AND "heldBalance" <= "balance");

ALTER TABLE "WalletTransaction"
    ADD CONSTRAINT "WalletTransaction_amount_chk" CHECK ("amountUsdCents" > 0),
  ADD CONSTRAINT "WalletTransaction_after_chk" CHECK (
    "balanceAfter" >= 0 AND "heldAfter" >= 0 AND "heldAfter" <= "balanceAfter"
  ),
  -- The original-currency columns travel together: all set or all empty.
  ADD CONSTRAINT "WalletTransaction_fx_chk" CHECK (
    ("originalAmountMinor" IS NULL AND "originalCurrency" IS NULL AND "fxRate" IS NULL AND "fxRateAt" IS NULL)
    OR ("originalAmountMinor" > 0 AND "originalCurrency" ~ '^[A-Z]{3}$' AND "fxRate" > 0 AND "fxRateAt" IS NOT NULL)
  ),
  ADD CONSTRAINT "WalletTransaction_reference_chk" CHECK (
    ("type" = 'TOPUP_CREDIT' AND "paymentId" IS NOT NULL)
    OR ("type" IN ('ORDER_HOLD', 'ORDER_CAPTURE', 'ORDER_RELEASE', 'ORDER_REFUND') AND "orderId" IS NOT NULL)
  );

ALTER TABLE "Coupon"
    ADD CONSTRAINT "Coupon_code_chk" CHECK ("code" ~ '^[A-Z0-9]{3,32}$'),
    ADD CONSTRAINT "Coupon_percent_chk" CHECK ("percentOff" BETWEEN 1 AND 100),
    ADD CONSTRAINT "Coupon_cap_chk" CHECK ("maxDiscountUsdCents" IS NULL OR "maxDiscountUsdCents" > 0),
    ADD CONSTRAINT "Coupon_window_chk" CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" < "endsAt");

ALTER TABLE "DeliverySlotCapacity"
    ADD CONSTRAINT "DeliverySlotCapacity_booked_chk" CHECK (
        "booked" >= 0 AND ("capacity" IS NULL OR ("capacity" >= 0 AND "booked" <= "capacity"))
        );

ALTER TABLE "Order"
    ADD CONSTRAINT "Order_amounts_chk" CHECK (
        "subtotalUsdCents" > 0 AND "shippingUsdCents" >= 0 AND "discountUsdCents" >= 0
            AND "totalUsdCents" >= 0 AND "walletUsdCents" >= 0 AND "gatewayUsdCents" >= 0
        ),
  ADD CONSTRAINT "Order_total_chk" CHECK (
    "totalUsdCents" = "subtotalUsdCents" + "shippingUsdCents" - "discountUsdCents"
    AND "discountUsdCents" <= "subtotalUsdCents"
  ),
  ADD CONSTRAINT "Order_split_chk" CHECK ("walletUsdCents" + "gatewayUsdCents" = "totalUsdCents"),
  ADD CONSTRAINT "Order_coupon_chk" CHECK (
    ("couponCode" IS NULL AND "couponPercent" IS NULL AND "discountUsdCents" = 0)
    OR ("couponCode" IS NOT NULL AND "couponPercent" BETWEEN 1 AND 100)
  ),
  ADD CONSTRAINT "Order_fx_chk" CHECK ("displayCurrency" ~ '^[A-Z]{3}$' AND "fxRate" > 0),
  ADD CONSTRAINT "Order_key_chk" CHECK (char_length("idempotencyKey") BETWEEN 8 AND 64),
  ADD CONSTRAINT "Order_paid_chk" CHECK (("status" = 'PAID') = ("paidAt" IS NOT NULL)),
  ADD CONSTRAINT "Order_country_chk" CHECK ("shipCountry" ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT "Order_expiry_chk" CHECK ("expiresAt" > "createdAt");

ALTER TABLE "OrderItem"
    ADD CONSTRAINT "OrderItem_quantity_chk" CHECK ("quantity" BETWEEN 1 AND 10),
  ADD CONSTRAINT "OrderItem_price_chk" CHECK ("unitPriceUsdCents" >= 0),
  ADD CONSTRAINT "OrderItem_line_chk" CHECK ("lineTotalUsdCents" = "unitPriceUsdCents" * "quantity");

ALTER TABLE "Payment"
    ADD CONSTRAINT "Payment_amount_chk" CHECK ("amountUsdCents" > 0 AND "originalAmountMinor" > 0),
  ADD CONSTRAINT "Payment_fx_chk" CHECK ("originalCurrency" ~ '^[A-Z]{3}$' AND "fxRate" > 0),
  ADD CONSTRAINT "Payment_purpose_chk" CHECK (("purpose" = 'ORDER') = ("orderId" IS NOT NULL)),
  -- A wallet top-up is between 1 and 10,000 USD.
  ADD CONSTRAINT "Payment_topup_range_chk" CHECK (
    "purpose" <> 'WALLET_TOPUP' OR "amountUsdCents" BETWEEN 100 AND 1000000
  ),
  ADD CONSTRAINT "Payment_verified_chk" CHECK ("status" <> 'SUCCEEDED' OR "verifiedAt" IS NOT NULL),
  ADD CONSTRAINT "Payment_expiry_chk" CHECK ("expiresAt" > "createdAt");

ALTER TABLE "StockReservation"
    ADD CONSTRAINT "StockReservation_quantity_chk" CHECK ("quantity" > 0);

/* ---------------------------------------------------------------------------
   2) Partial unique indexes (idempotency and mutual exclusion in the database)
   --------------------------------------------------------------------------- */

-- Each order step happens at most once per wallet.
CREATE UNIQUE INDEX "WalletTransaction_order_step_key"
    ON "WalletTransaction" ("walletId", "type", "orderId")
    WHERE "type" IN ('ORDER_HOLD', 'ORDER_CAPTURE', 'ORDER_RELEASE', 'ORDER_REFUND');

-- A hold ends in a capture or a release, never both.
CREATE UNIQUE INDEX "WalletTransaction_hold_outcome_key"
    ON "WalletTransaction" ("walletId", "orderId")
    WHERE "type" IN ('ORDER_CAPTURE', 'ORDER_RELEASE');

-- A payment credits the wallet at most once.
CREATE UNIQUE INDEX "WalletTransaction_topup_key"
    ON "WalletTransaction" ("paymentId")
    WHERE "type" = 'TOPUP_CREDIT';

-- At most one live gateway attempt per order.
CREATE UNIQUE INDEX "Payment_one_live_per_order_key"
    ON "Payment" ("orderId")
    WHERE "orderId" IS NOT NULL AND "status" IN ('PENDING', 'PROCESSING');

/* ---------------------------------------------------------------------------
   3) Triggers: immutability and allowed state changes
   --------------------------------------------------------------------------- */

CREATE FUNCTION "forbid_change"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% on "%" is not allowed', TG_OP, TG_TABLE_NAME USING ERRCODE = '23000';
END;
$$ LANGUAGE plpgsql;

-- The ledger and order lines are never changed or removed; orders and payments are never removed.
CREATE TRIGGER "WalletTransaction_immutable" BEFORE UPDATE OR DELETE ON "WalletTransaction"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "OrderItem_immutable" BEFORE UPDATE OR DELETE ON "OrderItem"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "Order_no_delete" BEFORE DELETE ON "Order"
    FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "Payment_no_delete" BEFORE DELETE ON "Payment"
    FOR EACH ROW EXECUTE FUNCTION "forbid_change"();
CREATE TRIGGER "PaymentEvent_immutable" BEFORE UPDATE OR DELETE ON "PaymentEvent"
  FOR EACH ROW EXECUTE FUNCTION "forbid_change"();

-- Everything except status, gatewayRef, verifiedAt and updatedAt is frozen once a payment exists.
CREATE FUNCTION "payment_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."userId" IS DISTINCT FROM OLD."userId"
     OR NEW."purpose" IS DISTINCT FROM OLD."purpose"
     OR NEW."orderId" IS DISTINCT FROM OLD."orderId"
     OR NEW."provider" IS DISTINCT FROM OLD."provider"
     OR NEW."amountUsdCents" IS DISTINCT FROM OLD."amountUsdCents"
     OR NEW."originalAmountMinor" IS DISTINCT FROM OLD."originalAmountMinor"
     OR NEW."originalCurrency" IS DISTINCT FROM OLD."originalCurrency"
     OR NEW."fxRate" IS DISTINCT FROM OLD."fxRate"
     OR NEW."fxRateAt" IS DISTINCT FROM OLD."fxRateAt"
     OR NEW."authority" IS DISTINCT FROM OLD."authority"
     OR NEW."expiresAt" IS DISTINCT FROM OLD."expiresAt"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'Payment conversion data is immutable' USING ERRCODE = '23000';
END IF;

  IF NEW."status" <> OLD."status" AND NOT (
    (OLD."status"::text, NEW."status"::text) IN (
      ('PENDING', 'PROCESSING'), ('PENDING', 'SUCCEEDED'), ('PENDING', 'FAILED'),
      ('PENDING', 'CANCELLED'), ('PENDING', 'EXPIRED'),
      ('PROCESSING', 'SUCCEEDED'), ('PROCESSING', 'FAILED'),
      ('PROCESSING', 'CANCELLED'), ('PROCESSING', 'EXPIRED')
    )
  ) THEN
    RAISE EXCEPTION 'Payment status % -> % is not allowed', OLD."status", NEW."status" USING ERRCODE = '23000';
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Payment_guard" BEFORE UPDATE ON "Payment"
    FOR EACH ROW EXECUTE FUNCTION "payment_guard"();

-- An order payment must be for exactly the part of the order that goes to the gateway.
CREATE FUNCTION "payment_matches_order"() RETURNS trigger AS $$
DECLARE
expected BIGINT;
  owner TEXT;
BEGIN
  IF NEW."orderId" IS NULL THEN RETURN NEW; END IF;

SELECT "gatewayUsdCents", "userId" INTO expected, owner FROM "Order" WHERE "id" = NEW."orderId";
IF expected IS NULL OR expected <> NEW."amountUsdCents" OR owner <> NEW."userId" THEN
    RAISE EXCEPTION 'Payment does not match its order' USING ERRCODE = '23000';
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Payment_matches_order" BEFORE INSERT ON "Payment"
    FOR EACH ROW EXECUTE FUNCTION "payment_matches_order"();

-- An order's amounts, rate, address and delivery are frozen; only status and paidAt change.
CREATE FUNCTION "order_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."userId" IS DISTINCT FROM OLD."userId"
     OR NEW."idempotencyKey" IS DISTINCT FROM OLD."idempotencyKey"
     OR NEW."displayCurrency" IS DISTINCT FROM OLD."displayCurrency"
     OR NEW."fxRate" IS DISTINCT FROM OLD."fxRate"
     OR NEW."fxRateAt" IS DISTINCT FROM OLD."fxRateAt"
     OR NEW."subtotalUsdCents" IS DISTINCT FROM OLD."subtotalUsdCents"
     OR NEW."shippingUsdCents" IS DISTINCT FROM OLD."shippingUsdCents"
     OR NEW."discountUsdCents" IS DISTINCT FROM OLD."discountUsdCents"
     OR NEW."totalUsdCents" IS DISTINCT FROM OLD."totalUsdCents"
     OR NEW."walletUsdCents" IS DISTINCT FROM OLD."walletUsdCents"
     OR NEW."gatewayUsdCents" IS DISTINCT FROM OLD."gatewayUsdCents"
     OR NEW."couponCode" IS DISTINCT FROM OLD."couponCode"
     OR NEW."couponPercent" IS DISTINCT FROM OLD."couponPercent"
     OR NEW."sourceAddressId" IS DISTINCT FROM OLD."sourceAddressId"
     OR NEW."shipLabel" IS DISTINCT FROM OLD."shipLabel"
     OR NEW."shipFirstName" IS DISTINCT FROM OLD."shipFirstName"
     OR NEW."shipLastName" IS DISTINCT FROM OLD."shipLastName"
     OR NEW."shipPhone" IS DISTINCT FROM OLD."shipPhone"
     OR NEW."shipCountry" IS DISTINCT FROM OLD."shipCountry"
     OR NEW."shipRegion" IS DISTINCT FROM OLD."shipRegion"
     OR NEW."shipCity" IS DISTINCT FROM OLD."shipCity"
     OR NEW."shipStreet" IS DISTINCT FROM OLD."shipStreet"
     OR NEW."shipPostalCode" IS DISTINCT FROM OLD."shipPostalCode"
     OR NEW."shipPlate" IS DISTINCT FROM OLD."shipPlate"
     OR NEW."shipUnit" IS DISTINCT FROM OLD."shipUnit"
     OR NEW."deliveryDate" IS DISTINCT FROM OLD."deliveryDate"
     OR NEW."deliverySlot" IS DISTINCT FROM OLD."deliverySlot"
     OR NEW."expiresAt" IS DISTINCT FROM OLD."expiresAt"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'Order snapshot is immutable' USING ERRCODE = '23000';
END IF;

  IF NEW."status" <> OLD."status" AND NOT (
    (OLD."status"::text, NEW."status"::text) IN (
      ('PENDING_PAYMENT', 'PAYMENT_PROCESSING'), ('PENDING_PAYMENT', 'PAID'),
      ('PENDING_PAYMENT', 'PAYMENT_FAILED'), ('PENDING_PAYMENT', 'CANCELLED'), ('PENDING_PAYMENT', 'EXPIRED'),
      ('PAYMENT_PROCESSING', 'PAID'), ('PAYMENT_PROCESSING', 'PAYMENT_FAILED'),
      ('PAYMENT_PROCESSING', 'CANCELLED'), ('PAYMENT_PROCESSING', 'EXPIRED')
    )
  ) THEN
    RAISE EXCEPTION 'Order status % -> % is not allowed', OLD."status", NEW."status" USING ERRCODE = '23000';
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Order_guard" BEFORE UPDATE ON "Order"
    FOR EACH ROW EXECUTE FUNCTION "order_guard"();

-- A reservation is released or confirmed once, and its size never changes.
CREATE FUNCTION "reservation_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."orderId" IS DISTINCT FROM OLD."orderId"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
     OR (TG_TABLE_NAME = 'StockReservation' AND (
          NEW."variantId" IS DISTINCT FROM OLD."variantId" OR NEW."quantity" IS DISTINCT FROM OLD."quantity"))
     OR (TG_TABLE_NAME = 'DeliveryReservation' AND (
          NEW."date" IS DISTINCT FROM OLD."date" OR NEW."slot" IS DISTINCT FROM OLD."slot"
          OR NEW."counted" IS DISTINCT FROM OLD."counted")) THEN
    RAISE EXCEPTION 'Reservation details are immutable' USING ERRCODE = '23000';
END IF;

  IF NEW."status" <> OLD."status" AND OLD."status" <> 'ACTIVE' THEN
    RAISE EXCEPTION 'A % reservation cannot change again', OLD."status" USING ERRCODE = '23000';
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StockReservation_guard" BEFORE UPDATE ON "StockReservation"
    FOR EACH ROW EXECUTE FUNCTION "reservation_guard"();
CREATE TRIGGER "DeliveryReservation_guard" BEFORE UPDATE ON "DeliveryReservation"
    FOR EACH ROW EXECUTE FUNCTION "reservation_guard"();

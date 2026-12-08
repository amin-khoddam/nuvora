-- The shared "reservation_guard" read columns that exist on only one of the two tables,
-- so every UPDATE on either table failed. Each table now has its own trigger function.

DROP TRIGGER "StockReservation_guard" ON "StockReservation";
DROP TRIGGER "DeliveryReservation_guard" ON "DeliveryReservation";
DROP FUNCTION "reservation_guard"();

-- A stock reservation is confirmed or released once, and its size never changes.
CREATE FUNCTION "stock_reservation_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."orderId" IS DISTINCT FROM OLD."orderId"
     OR NEW."variantId" IS DISTINCT FROM OLD."variantId"
     OR NEW."quantity" IS DISTINCT FROM OLD."quantity"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'Reservation details are immutable' USING ERRCODE = '23000';
END IF;

  IF NEW."status" <> OLD."status" AND OLD."status" <> 'ACTIVE' THEN
    RAISE EXCEPTION 'A % reservation cannot change again', OLD."status" USING ERRCODE = '23000';
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "delivery_reservation_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."orderId" IS DISTINCT FROM OLD."orderId"
     OR NEW."date" IS DISTINCT FROM OLD."date"
     OR NEW."slot" IS DISTINCT FROM OLD."slot"
     OR NEW."counted" IS DISTINCT FROM OLD."counted"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'Reservation details are immutable' USING ERRCODE = '23000';
END IF;

  IF NEW."status" <> OLD."status" AND OLD."status" <> 'ACTIVE' THEN
    RAISE EXCEPTION 'A % reservation cannot change again', OLD."status" USING ERRCODE = '23000';
END IF;
RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "StockReservation_guard" BEFORE UPDATE ON "StockReservation"
    FOR EACH ROW EXECUTE FUNCTION "stock_reservation_guard"();
CREATE TRIGGER "DeliveryReservation_guard" BEFORE UPDATE ON "DeliveryReservation"
    FOR EACH ROW EXECUTE FUNCTION "delivery_reservation_guard"();
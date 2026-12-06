import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTeachersTransaction, newPaymentReference, readMetadata } from "./paystack-tags";

describe("Teachers payment tags", () => {
  it("makes VKT- references Paystack accepts", () => {
    const ref = newPaymentReference();
    assert.match(ref, /^VKT-[a-z0-9]+-[0-9a-f]{20}$/);
    assert.match(ref, /^[A-Za-z0-9.=-]+$/);
    assert.notEqual(ref, newPaymentReference());
  });
  it("accepts a transaction with both tags", () =>
    assert.equal(isTeachersTransaction({ reference: "VKT-abc-123", metadata: { app: "vikidemy-teachers" } }), true));
  it("accepts metadata sent back as a JSON string", () =>
    assert.equal(isTeachersTransaction({ reference: "VKT-abc-123", metadata: '{"app":"vikidemy-teachers"}' }), true));
  it("ignores Hub transactions", () => {
    assert.equal(isTeachersTransaction({ reference: "T1234567", metadata: { program: "reading_club" } }), false);
    assert.equal(isTeachersTransaction({ reference: "T1234567", metadata: { app: "vikidemy-teachers" } }), false);
  });
  it("ignores a VKT- reference without the app tag", () => assert.equal(isTeachersTransaction({ reference: "VKT-x", metadata: {} }), false));
  it("ignores old vt_ references", () => assert.equal(isTeachersTransaction({ reference: "vt_abc", metadata: { app: "vikidemy-teachers" } }), false));
  it("reads bad metadata as empty", () => {
    assert.deepEqual(readMetadata("not json"), {});
    assert.deepEqual(readMetadata(null), {});
    assert.deepEqual(readMetadata([1]), {});
  });
});

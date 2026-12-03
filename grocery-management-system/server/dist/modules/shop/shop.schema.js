import { ONLINE_FULFILMENTS, ONLINE_PAYMENT_PREFERENCES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { id, optionalEmail, optionalId, optionalText, quantity, requiredText, searchText } from "../../lib/validators.js";
/** "+855 12 345 678", "012-345-678" → "012345678". Accounts are looked up by these digits. */
export function normalizePhone(value) {
    let digits = value.replace(/\D/g, "");
    if (digits.startsWith("855"))
        digits = `0${digits.slice(3)}`;
    return digits;
}
export const phone = z
    .string()
    .trim()
    .transform(normalizePhone)
    .refine((digits) => digits.length >= 8 && digits.length <= 15, "Enter a valid phone number");
export const password = z.string().min(8, "Use at least 8 characters").max(100);
export const registerSchema = z.object({ name: requiredText("Name", 150), phone, password, email: optionalEmail, address: optionalText(500) });
export const shopLoginSchema = z.object({ phone, password: z.string().min(1, "Enter your password").max(100) });
export const profileSchema = z.object({ name: requiredText("Name", 150), email: optionalEmail, address: optionalText(500) });
export const shopPasswordSchema = z.object({ currentPassword: z.string().min(1).max(100), newPassword: password });
export const shopProductListSchema = paginationQuerySchema.extend({
    search: searchText,
    categoryId: optionalId("category"),
    sort: z.enum(["name", "newest"]).default("name"),
});
const cartItems = z
    .array(z.object({ productUnitId: id("product"), quantity: quantity() }))
    .min(1, "Your cart is empty")
    .max(100, "Order at most 100 different items at a time");
const couponCode = z.string().trim().toUpperCase().max(40).or(z.literal("")).transform((v) => v || null).nullish();
export const cartSchema = z.object({ items: cartItems, couponCode });
export const orderSchema = z
    .object({
    clientOrderId: z.uuid().optional(),
    items: cartItems,
    couponCode,
    fulfilment: z.enum(ONLINE_FULFILMENTS),
    paymentPreference: z.enum(ONLINE_PAYMENT_PREFERENCES),
    contactName: requiredText("Name", 150),
    contactPhone: requiredText("Phone", 30),
    deliveryAddress: optionalText(500),
    preferredTime: optionalText(100),
    notes: optionalText(1000),
})
    .refine((input) => input.fulfilment !== "DELIVERY" || !!input.deliveryAddress, { message: "Enter the delivery address", path: ["deliveryAddress"] });
export const shopOrderListSchema = paginationQuerySchema.extend({ status: z.enum(["open", "done"]).optional() });
export const customerCancelSchema = z.object({ reason: optionalText(255) });
/** Staff turning online access on/off for a customer, or resetting the password. */
export const onlineAccessSchema = z
    .object({ phone: phone.optional(), password: password.optional(), isActive: z.boolean().optional() })
    .refine((input) => input.phone !== undefined || input.password !== undefined || input.isActive !== undefined, { message: "Nothing to change", path: ["isActive"] });
//# sourceMappingURL=shop.schema.js.map
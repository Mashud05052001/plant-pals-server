import { z } from 'zod';

const paymentValidationSchema = z.object({
  body: z.object({
    customerPhone: z
      .string({
        required_error: 'Customer phone number is required',
      })
      .regex(/^(?:\+88)?01[3-9]\d{8}$/, 'Please enter a valid Bangladeshi phone number'),
    // Both fields are ignored by the server (price and cancel link are set
    // server-side). Kept optional so older clients still work.
    cancleUrl: z.string().optional(),
    totalAmount: z.number().optional(),
  }),
});

export default paymentValidationSchema;

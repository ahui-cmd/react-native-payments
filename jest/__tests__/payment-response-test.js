/**
 * MIT License
 *
 * Copyright (C) 2026 Huawei Device Co., Ltd.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const {loadPlatform} = require('../helpers/load-platform');

const responseData = overrides =>
  Object.assign(
    {
      requestId: 'order',
      methodName: 'huawei-pay',
      details: {status: 'submitted', requiresServerVerification: true},
      shippingAddress: {recipient: 'Ada Lovelace'},
      shippingOption: 'express',
      payerName: 'Ada Lovelace',
      payerPhone: '555-0100',
      payerEmail: 'ada@example.com',
    },
    overrides,
  );

describe('PaymentResponse', () => {
  it('exposes the payment details', () => {
    const {PaymentResponse} = loadPlatform('harmony');
    const data = responseData();
    const response = new PaymentResponse(data);

    expect(response.requestId).toBe('order');
    expect(response.methodName).toBe('huawei-pay');
    expect(response.details).toBe(data.details);
    expect(response.shippingAddress).toBe(data.shippingAddress);
    expect(response.shippingOption).toBe('express');
    expect(response.payerName).toBe('Ada Lovelace');
    expect(response.payerPhone).toBe('555-0100');
    expect(response.payerEmail).toBe('ada@example.com');
  });

  it('completes a Huawei Pay payment once', async () => {
    const {PaymentResponse} = loadPlatform('harmony');
    const response = new PaymentResponse(responseData());

    await expect(response.complete('success')).resolves.toBeUndefined();
    expect(response._completeCalled).toBe(true);
    expect(() => response.complete('success')).toThrow('InvalidStateError');
  });

  it('hands the payment status of other payment methods to the native module, once', () => {
    const ReactNativePayments = {complete: jest.fn()};
    const {PaymentResponse} = loadPlatform('ios', {NativeModules: {ReactNativePayments}});
    const response = new PaymentResponse(responseData({methodName: 'apple-pay'}));

    response.complete('success');

    expect(ReactNativePayments.complete).toHaveBeenCalledWith('success', expect.any(Function));
    expect(response._completeCalled).toBe(true);
    expect(() => response.complete('success')).toThrow('InvalidStateError');
  });
});

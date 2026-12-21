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

const {DOMException, TypeError, ConstructorError, GatewayError} = require('../../js/PaymentRequest/errors');

describe('errors', () => {
  it('prefixes messages with the library name', () => {
    expect(new TypeError('boom').message).toBe('[ReactNativePayments] TypeError: boom');
    expect(new TypeError('boom')).toBeInstanceOf(Error);
  });

  it('DOMException uses the message of a known error type', () => {
    expect(new DOMException('AbortError').message).toBe('[ReactNativePayments] DOMException: The operation was aborted.');
    expect(new DOMException('InvalidStateError').message).toBe(
      '[ReactNativePayments] DOMException: The object is in an invalid state.',
    );
    expect(new DOMException('NotAllowedError').message).toBe(
      '[ReactNativePayments] DOMException: The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.',
    );
    expect(new DOMException('NotSupportedError').message).toBe('[ReactNativePayments] DOMException: The operation is not supported.');
    expect(new DOMException('SecurityError').message).toBe('[ReactNativePayments] DOMException: The operation is insecure.');
  });

  it('DOMException falls back to the text it is given', () => {
    expect(new DOMException('The payment method is not supported').message).toBe(
      '[ReactNativePayments] DOMException: The payment method is not supported',
    );
  });

  it('ConstructorError names the constructor', () => {
    expect(new ConstructorError('At least one payment method is required').message).toBe(
      "[ReactNativePayments] Failed to construct 'PaymentRequest':  At least one payment method is required",
    );
  });

  it('GatewayError reports the gateway failure as it is', () => {
    expect(new GatewayError('gateway exploded').message).toBe('gateway exploded');
    expect(new GatewayError('gateway exploded')).toBeInstanceOf(Error);
  });
});

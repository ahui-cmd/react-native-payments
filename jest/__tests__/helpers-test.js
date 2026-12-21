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

const {
  isValidDecimalMonetaryValue,
  isNegative,
  isValidStringAmount,
  toNumber,
  toString,
  convertObjectAmountToString,
  convertDetailAmountsToString,
  getPlatformMethodData,
  validateTotal,
  validatePaymentMethods,
  validateDisplayItems,
  validateShippingOptions,
  getSelectedShippingOption,
  hasGatewayConfig,
  getGatewayName,
  validateGateway,
} = require('../../js/PaymentRequest/helpers');
const {ConstructorError, DOMException} = require('../../js/PaymentRequest/errors');

function catchError(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error('Expected the function to throw.');
}

const item = (value, label = 'Goods') => ({label, amount: {currency: 'CNY', value}});

describe('amount helpers', () => {
  it.each([
    [1, true],
    [0, true],
    [1.5, true],
    ['1.00', true],
    ['9.999', true],
    ['.5', true],
    ['1.', false],
    ['1e3', false],
    ['abc', false],
    ['', false],
  ])('isValidDecimalMonetaryValue(%p) returns %p', (value, expected) => {
    expect(isValidDecimalMonetaryValue(value)).toBe(expected);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an array', []],
    ['an object', {}],
    ['a function', () => {}],
  ])('isValidDecimalMonetaryValue rejects %s', (name, value) => {
    expect(isValidDecimalMonetaryValue(value)).toBe(false);
  });

  it('detects negative amounts given as numbers or strings', () => {
    expect(isNegative(-1)).toBe(true);
    expect(isNegative(0)).toBe(false);
    expect(isNegative(1)).toBe(false);
    expect(isNegative('-1.00')).toBe(true);
    expect(isNegative('1.00')).toBe(false);
  });

  it('rejects string amounts with a trailing decimal point', () => {
    expect(isValidStringAmount('9.999')).toBe(true);
    expect(isValidStringAmount('9')).toBe(true);
    expect(isValidStringAmount('9.')).toBe(false);
  });

  it('converts float and integer strings to numbers', () => {
    expect(toNumber('9.999')).toBe(9.999);
    expect(toNumber('9.9')).toBe(9.9);
    expect(toNumber('9')).toBe(9);
    expect(toNumber('abc')).toBeUndefined();
  });

  it('stringifies numbers and keeps strings as they are', () => {
    expect(toString(1)).toBe('1');
    expect(toString('1.00')).toBe('1.00');
  });
});

describe('amount normalisation', () => {
  it('converts the amount value to a string without mutating the item', () => {
    const goods = item(1);
    expect(convertObjectAmountToString(goods)).toEqual({
      label: 'Goods',
      amount: {value: '1', currency: 'CNY'},
    });
    expect(goods.amount.value).toBe(1);
  });

  it('converts total, display items and shipping options', () => {
    const details = {
      id: 'order',
      total: item(1, 'Total'),
      displayItems: [item('1.00')],
      shippingOptions: [{id: 'standard', label: 'Standard', amount: {currency: 'CNY', value: 0}}],
    };

    expect(convertDetailAmountsToString(details)).toEqual({
      total: {label: 'Total', amount: {value: '1', currency: 'CNY'}},
      displayItems: [{label: 'Goods', amount: {value: '1.00', currency: 'CNY'}}],
      shippingOptions: [{id: 'standard', label: 'Standard', amount: {value: '0', currency: 'CNY'}}],
    });
  });
});

describe('getPlatformMethodData', () => {
  const methodData = [
    {supportedMethods: ['huawei-pay'], data: {orderStr: 'order'}},
    {supportedMethods: ['apple-pay'], data: {merchantId: 'merchant-id'}},
    {supportedMethods: ['android-pay'], data: {merchantName: 'merchant'}},
  ];

  it('returns the data of the method supported by the platform', () => {
    expect(getPlatformMethodData(methodData, 'harmony')).toEqual({orderStr: 'order'});
    expect(getPlatformMethodData(methodData, 'ios')).toEqual({merchantId: 'merchant-id'});
    expect(getPlatformMethodData(methodData, 'android')).toEqual({merchantName: 'merchant'});
  });

  it('returns an empty object on HarmonyOS when the method has no data or is missing', () => {
    expect(getPlatformMethodData([{supportedMethods: ['huawei-pay']}], 'harmony')).toEqual({});
    expect(getPlatformMethodData([{supportedMethods: ['apple-pay'], data: {}}], 'harmony')).toEqual({});
  });

  it.each(['ios', 'android'])('throws a DOMException on %s when the platform method is missing', os => {
    const error = catchError(() => getPlatformMethodData([{supportedMethods: ['huawei-pay'], data: {}}], os));
    expect(error).toBeInstanceOf(DOMException);
    expect(error.message).toContain('The payment method is not supported');
  });
});

describe('validateTotal', () => {
  it('accepts string and numeric totals, including zero', () => {
    expect(() => validateTotal(item('1.00', 'Total'))).not.toThrow();
    expect(() => validateTotal(item(1, 'Total'))).not.toThrow();
    expect(() => validateTotal(item(0, 'Total'))).not.toThrow();
  });

  it('throws a plain Error by default and the given error type otherwise', () => {
    const plain = catchError(() => validateTotal(undefined));
    expect(plain).toBeInstanceOf(Error);
    expect(plain.constructor).toBe(Error);

    const constructorError = catchError(() => validateTotal(undefined, ConstructorError));
    expect(constructorError).toBeInstanceOf(ConstructorError);
    expect(constructorError.message).toContain("Failed to construct 'PaymentRequest'");
  });

  it('rejects a missing total', () => {
    expect(() => validateTotal(undefined, ConstructorError)).toThrow('required member total is undefined.');
  });

  it('rejects a total without an amount value', () => {
    expect(() => validateTotal({label: 'Total'}, ConstructorError)).toThrow('Missing required member(s): amount, label.');
    expect(() => validateTotal({label: 'Total', amount: {currency: 'CNY'}}, ConstructorError)).toThrow(
      'Missing required member(s): amount, label.',
    );
  });

  it('rejects a total that is not a valid amount', () => {
    expect(() => validateTotal(item('1.', 'Total'), ConstructorError)).toThrow(
      "'1.' is not a valid amount format for total",
    );
  });

  it('rejects a negative total', () => {
    expect(() => validateTotal(item('-1', 'Total'), ConstructorError)).toThrow(
      'Total amount value should be non-negative',
    );
  });
});

describe('validatePaymentMethods', () => {
  it('serializes the supported methods and their data', () => {
    expect(
      validatePaymentMethods([
        {supportedMethods: ['apple-pay'], data: {merchantId: 'merchant-id'}},
        {supportedMethods: ['huawei-pay', 'other-pay']},
      ]),
    ).toEqual([
      [['apple-pay'], '{"merchantId":"merchant-id"}'],
      [['huawei-pay', 'other-pay'], null],
    ]);
  });

  it('requires at least one payment method', () => {
    expect(() => validatePaymentMethods([])).toThrow('At least one payment method is required');
  });

  it('requires an iterable list of supported methods', () => {
    expect(() => validatePaymentMethods([{}])).toThrow('required member supportedMethods is undefined.');
    expect(() => validatePaymentMethods([{supportedMethods: 'huawei-pay'}])).toThrow(
      'required member supportedMethods is not iterable.',
    );
    expect(() => validatePaymentMethods([{supportedMethods: []}])).toThrow(
      'at least one payment method identifier',
    );
  });

  it('throws constructor errors', () => {
    expect(catchError(() => validatePaymentMethods([]))).toBeInstanceOf(ConstructorError);
  });
});

describe('validateDisplayItems', () => {
  it('accepts missing display items and numeric string or number amounts', () => {
    expect(() => validateDisplayItems(undefined)).not.toThrow();
    expect(() => validateDisplayItems([item('1.00'), item(0), item(2.5)])).not.toThrow();
  });

  it('throws a plain Error by default and the given error type otherwise', () => {
    expect(catchError(() => validateDisplayItems([{}])).constructor).toBe(Error);
    expect(catchError(() => validateDisplayItems([{}], ConstructorError))).toBeInstanceOf(ConstructorError);
  });

  it('rejects a display item without a value', () => {
    expect(() => validateDisplayItems([{}], ConstructorError)).toThrow('required member value is undefined.');
    expect(() => validateDisplayItems([item(null)], ConstructorError)).toThrow('required member value is undefined.');
  });

  it('rejects a display item with an invalid amount', () => {
    expect(() => validateDisplayItems([item('1.00'), item('1.')], ConstructorError)).toThrow(
      "'1.' is not a valid amount format for display items",
    );
  });
});

describe('validateShippingOptions', () => {
  const option = (id, value = '0.00') => ({id, label: id, amount: {currency: 'CNY', value}});

  it('accepts missing or empty shipping options', () => {
    expect(validateShippingOptions({}, ConstructorError)).toBeUndefined();
    expect(validateShippingOptions({shippingOptions: []}, ConstructorError)).toBeUndefined();
    expect(() => validateShippingOptions({shippingOptions: [option('standard')]}, ConstructorError)).not.toThrow();
  });

  it('throws a plain Error by default and the given error type otherwise', () => {
    expect(catchError(() => validateShippingOptions({shippingOptions: {}})).constructor).toBe(Error);
    expect(catchError(() => validateShippingOptions({shippingOptions: {}}, ConstructorError))).toBeInstanceOf(
      ConstructorError,
    );
  });

  it('rejects shipping options that are not an array', () => {
    expect(() => validateShippingOptions({shippingOptions: {id: 'standard'}}, ConstructorError)).toThrow(
      'Iterator getter is not callable.',
    );
  });

  it('rejects a shipping option without an id or with an invalid amount', () => {
    expect(() => validateShippingOptions({shippingOptions: [{label: 'Standard', amount: {currency: 'CNY', value: '1'}}]}, ConstructorError)).toThrow(
      'required member id is undefined.',
    );
    expect(() => validateShippingOptions({shippingOptions: [option('standard', '1.')]}, ConstructorError)).toThrow(
      "'1.' is not a valid amount format for shippingOptions",
    );
  });

  it('treats a null id as the string "null"', () => {
    const details = {shippingOptions: [option(null)]};
    validateShippingOptions(details, ConstructorError);
    expect(details.shippingOptions[0].id).toBe('null');
  });

  it('drops all shipping options when an identifier is used twice', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const details = {shippingOptions: [option('standard'), option('express'), option('standard')]};

    validateShippingOptions(details, ConstructorError);

    expect(details.shippingOptions).toEqual([]);
    expect(console.warn).toHaveBeenCalledWith(
      "[ReactNativePayments] Duplicate shipping option identifier 'standard' is treated as an invalid address indicator.",
    );
    console.warn.mockRestore();
  });
});

describe('getSelectedShippingOption', () => {
  it('returns null when the shipping options are missing or empty', () => {
    expect(getSelectedShippingOption(undefined)).toBe(null);
    expect(getSelectedShippingOption([])).toBe(null);
  });

  it('returns the id of the selected option, falling back to the first one', () => {
    const options = [{id: 'standard'}, {id: 'express', selected: true}];
    expect(getSelectedShippingOption(options)).toBe('express');
    expect(getSelectedShippingOption([{id: 'standard'}])).toBe('standard');
  });
});

describe('gateway helpers', () => {
  const tokenization = (parameters) => ({paymentMethodTokenizationParameters: {parameters}});
  const gateway = (name) => tokenization({gateway: name});

  it('detects a gateway configuration', () => {
    expect(hasGatewayConfig(gateway('stripe'))).toBe(true);
  });

  it.each([
    ['no method data', undefined],
    ['null method data', null],
    ['no tokenization parameters', {}],
    ['no parameters', {paymentMethodTokenizationParameters: {}}],
    ['parameters that are not an object', {paymentMethodTokenizationParameters: {parameters: 'stripe'}}],
    ['no gateway', tokenization({})],
    ['a gateway that is not a string', tokenization({gateway: 1})],
  ])('hasGatewayConfig returns false for %s', (name, methodData) => {
    expect(hasGatewayConfig(methodData)).toBe(false);
  });

  it('reads the gateway name', () => {
    expect(getGatewayName(gateway('braintree'))).toBe('braintree');
  });

  it('accepts supported gateways and rejects anything else', () => {
    expect(() => validateGateway('stripe', ['stripe', 'braintree'])).not.toThrow();
    expect(() => validateGateway('example', ['stripe', 'braintree'])).toThrow(
      '"example" is not a supported gateway.',
    );
    expect(() => validateGateway()).toThrow('"" is not a supported gateway.');
  });
});

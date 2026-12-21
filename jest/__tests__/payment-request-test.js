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

const applePay = {supportedMethods: ['apple-pay'], data: {merchantId: 'merchant-id'}};
const androidPay = {supportedMethods: ['android-pay'], data: {merchantName: 'merchant-name'}};
const huaweiPay = {supportedMethods: ['huawei-pay'], data: {orderStr: 'order'}};

const total = (value = '20.00') => ({label: 'Total', amount: {currency: 'USD', value}});
const normalizedTotal = (value = '20.00') => ({label: 'Total', amount: {value, currency: 'USD'}});
const details = () => ({id: 'order', total: total()});
const detailsWithShipping = () => ({id: 'order', total: total(), shippingOptions: shippingOptions()});
const shippingOptions = () => [
  {id: 'standard', label: 'Standard', amount: {currency: 'USD', value: '0.00'}},
  {id: 'express', label: 'Express', amount: {currency: 'USD', value: '10.00'}, selected: true},
];
const address = () => ({recipient: 'Ada Lovelace', phone: '555-0100', city: 'London', country: 'GB'});

// `NativeModules.ReactNativePayments` of the iOS / Android native module.
function nativeModule(os) {
  return {
    supportedGateways: ['stripe', 'braintree'],
    canMakePayments: true,
    canMakePaymentsUsingNetworks: jest.fn(),
    createPaymentRequest: jest.fn((method, requestDetails, options, callback) => callback(null)),
    handleDetailsUpdate: jest.fn((requestDetails, callback) => callback(null)),
    // Android Pay is shown directly, iOS presents the sheet created above.
    show: os === 'android'
      ? jest.fn((method, requestDetails, options, reject, resolve) => resolve('ignored'))
      : jest.fn(callback => callback(null)),
    abort: jest.fn(callback => callback(null)),
    complete: jest.fn((paymentStatus, callback) => callback(null)),
    getFullWalletAndroid: jest.fn(),
  };
}

function load(os) {
  const ReactNativePayments = os === 'harmony' ? undefined : nativeModule(os);
  return loadPlatform(os, {NativeModules: {ReactNativePayments}});
}

// Calls `show()` and emits a native event without awaiting the result.
function showAndEmit(loaded, paymentRequest, event, payload) {
  const promise = paymentRequest.show();
  loaded.reactNative.__emit(event, payload);
  return promise;
}

describe('PaymentRequest on HarmonyOS', () => {
  let loaded;
  let request;

  beforeEach(() => {
    loaded = load('harmony');
    loaded.reactNative.TurboModuleRegistry.get.mockReturnValue({
      isAvailable: jest.fn(() => Promise.resolve(true)),
      pay: jest.fn(() => new Promise(() => {})),
    });
    request = new loaded.PaymentRequest([huaweiPay], details());
  });

  it('closes the request when the user dismisses Payment Kit', async () => {
    const promise = showAndEmit(loaded, request, loaded.constants.USER_DISMISS_EVENT);

    await expect(promise).rejects.toThrow('AbortError');
    expect(request._state).toBe('closed');
    expect(loaded.reactNative.DeviceEventEmitter.removeSubscription).not.toHaveBeenCalled();
  });

  it('closes the request through removeSubscription when subscriptions cannot remove themselves', async () => {
    const DeviceEventEmitter = {addListener: jest.fn(), removeSubscription: jest.fn()};
    const custom = loadPlatform('harmony', {DeviceEventEmitter});
    const module = {isAvailable: jest.fn(() => Promise.resolve(true)), pay: jest.fn(() => Promise.resolve('submitted'))};
    custom.reactNative.TurboModuleRegistry.get.mockReturnValue(module);
    const customRequest = new custom.PaymentRequest([huaweiPay], details());

    await expect(customRequest.show()).resolves.toBeInstanceOf(custom.PaymentResponse);

    expect(DeviceEventEmitter.addListener).toHaveBeenCalledTimes(2);
    expect(DeviceEventEmitter.removeSubscription).toHaveBeenCalledTimes(2);
    expect(DeviceEventEmitter.removeSubscription.mock.calls.map(args => args[0])).toEqual([
      DeviceEventEmitter.addListener.mock.results[0].value,
      DeviceEventEmitter.addListener.mock.results[1].value,
    ]);
  });

  it('still closes the request when the emitter offers no way to unsubscribe', async () => {
    const DeviceEventEmitter = {addListener: jest.fn(() => ({}))};
    const custom = loadPlatform('harmony', {DeviceEventEmitter});
    custom.reactNative.TurboModuleRegistry.get.mockReturnValue({
      isAvailable: jest.fn(() => Promise.resolve(true)),
      pay: jest.fn(() => Promise.resolve('submitted')),
    });

    await expect(new custom.PaymentRequest([huaweiPay], details()).show()).resolves.toBeInstanceOf(
      custom.PaymentResponse,
    );
    expect(DeviceEventEmitter.addListener).toHaveBeenCalledTimes(2);
  });

  it('ignores listeners for events other than the shipping events', () => {
    const listener = jest.fn();
    expect(typeof request.addEventListener('shippingaddresschange', listener)).toBe('function');
    expect(typeof request.addEventListener('shippingoptionchange', listener)).toBe('function');
    expect(request.addEventListener('merchantvalidation', listener)).toBeUndefined();
  });

  it('accepts gateway parameters without validating the gateway', () => {
    const methodWithGateway = {
      supportedMethods: ['huawei-pay'],
      data: {orderStr: 'order', paymentMethodTokenizationParameters: {parameters: {gateway: 'example'}}},
    };
    expect(() => new loaded.PaymentRequest([methodWithGateway], details())).not.toThrow();
  });
});

describe('PaymentRequest on iOS', () => {
  let loaded;
  let PaymentRequest;
  let native;
  let reactNative;

  beforeEach(() => {
    loaded = load('ios');
    PaymentRequest = loaded.PaymentRequest;
    native = loaded.reactNative.NativeModules.ReactNativePayments;
    reactNative = loaded.reactNative;
  });

  function createRequest(requestDetails = details()) {
    return new PaymentRequest([applePay], requestDetails);
  }

  // iOS settles `show()` only once the user accepts the sheet.
  async function acceptAndAwait(promise) {
    reactNative.__emit(loaded.constants.USER_ACCEPT_EVENT, {transactionIdentifier: 'Simulated Identifier'});
    await promise;
  }

  it('creates the native request with the Apple Pay data and stringified amounts', () => {
    const options = {requestShipping: true, shippingType: 'shipping'};
    const request = new PaymentRequest([applePay], {id: 'order', total: total(20)}, options);

    expect(request.id).toBe('order');
    expect(request.shippingAddress).toBe(null);
    expect(request.shippingOption).toBe(null);
    expect(request.shippingType).toBe('shipping');
    expect(native.createPaymentRequest).toHaveBeenCalledWith(
      applePay.data,
      {total: normalizedTotal('20')},
      options,
      expect.any(Function),
    );
  });

  it('generates an id when the details do not have one', () => {
    const request = new PaymentRequest([applePay], {total: total()});
    expect(typeof request.id).toBe('string');
    expect(request.id.length).toBeGreaterThan(0);
  });

  it('throws a constructor error when it is created without payment methods', () => {
    expect(() => new PaymentRequest()).toThrow('At least one payment method is required');
  });

  it('rejects method data without Apple Pay', () => {
    expect(() => new PaymentRequest([{supportedMethods: ['google-pay'], data: {}}], details())).toThrow(
      'The payment method is not supported',
    );
    expect(native.createPaymentRequest).not.toHaveBeenCalled();
  });

  it('selects a shipping option and exposes the shipping type when shipping is requested', () => {
    const request = new PaymentRequest(
      [applePay],
      {id: 'order', total: total(), shippingOptions: shippingOptions()},
      {requestShipping: true, shippingType: 'delivery'},
    );
    expect(request.shippingOption).toBe('express');
    expect(request.shippingType).toBe('delivery');

    const withoutShipping = new PaymentRequest(
      [applePay],
      {id: 'order', total: total(), shippingOptions: shippingOptions()},
      {shippingType: 'delivery'},
    );
    expect(withoutShipping.shippingOption).toBe('express');
    expect(withoutShipping.shippingType).toBe(null);
  });

  it('validates the gateway against the gateways the native module supports', () => {
    const withGateway = gateway => ({
      supportedMethods: ['apple-pay'],
      data: {paymentMethodTokenizationParameters: {parameters: {gateway}}},
    });

    expect(() => new PaymentRequest([withGateway('stripe')], details())).not.toThrow();
    expect(() => new PaymentRequest([withGateway('example')], details())).toThrow(
      '"example" is not a supported gateway.',
    );
  });

  it('listens to the native Apple Pay events', () => {
    createRequest();

    expect(reactNative.DeviceEventEmitter.addListener.mock.calls.map(args => args[0])).toEqual([
      loaded.constants.USER_DISMISS_EVENT,
      loaded.constants.USER_ACCEPT_EVENT,
      loaded.constants.GATEWAY_ERROR_EVENT,
      loaded.constants.INTERNAL_SHIPPING_OPTION_CHANGE_EVENT,
      loaded.constants.INTERNAL_SHIPPING_ADDRESS_CHANGE_EVENT,
    ]);
  });

  it('resolves show with the payment response once the user accepts', async () => {
    const request = new PaymentRequest(
      [applePay],
      {id: 'order', total: total(), shippingOptions: shippingOptions()},
      {requestShipping: true, requestPayerName: true, requestPayerPhone: true, requestPayerEmail: true},
    );
    const promise = request.show();
    expect(request._state).toBe('interactive');

    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_ADDRESS_CHANGE_EVENT, address());
    reactNative.__emit(loaded.constants.USER_ACCEPT_EVENT, {
      transactionIdentifier: 'transaction',
      paymentData: '{"token":"payment-data"}',
      billingContact: '{"name":"Ada Lovelace"}',
      shippingContact: '{"name":"Ada Lovelace"}',
      paymentToken: 'payment-token',
      paymentMethod: {type: 'debit'},
    });

    const response = await promise;
    expect(response).toBeInstanceOf(loaded.PaymentResponse);
    expect(response.requestId).toBe('order');
    expect(response.methodName).toBe('apple-pay');
    expect(response.details).toEqual({
      paymentData: {token: 'payment-data'},
      billingContact: {name: 'Ada Lovelace'},
      shippingContact: {name: 'Ada Lovelace'},
      paymentToken: 'payment-token',
      transactionIdentifier: 'transaction',
      paymentMethod: {type: 'debit'},
    });
    expect(response.shippingAddress).toEqual(address());
    expect(response.shippingOption).toBe('express');
    expect(response.payerName).toBe('Ada Lovelace');
    expect(response.payerPhone).toBe('555-0100');
    expect(response.payerEmail).toBe(null);
    expect(native.show).toHaveBeenCalledWith(expect.any(Function));
  });

  it('leaves the payer and shipping details empty when they were not requested', async () => {
    const request = new PaymentRequest([applePay], {id: 'order', total: total(), shippingOptions: shippingOptions()});
    const promise = showAndEmit(loaded, request, loaded.constants.USER_ACCEPT_EVENT, {
      transactionIdentifier: 'Simulated Identifier',
      paymentMethod: {},
    });

    const response = await promise;
    expect(response.details.paymentData).toBe(null);
    expect(response.details.billingContact).toBe(null);
    expect(response.details.shippingContact).toBe(null);
    expect(response.shippingAddress).toBe(null);
    expect(response.shippingOption).toBe('express');
    expect(response.payerName).toBe(null);
    expect(response.payerPhone).toBe(null);
    expect(response.payerEmail).toBe(null);
  });

  it('falls back to null contacts when the native contact cannot be parsed', async () => {
    const request = createRequest();
    const promise = showAndEmit(loaded, request, loaded.constants.USER_ACCEPT_EVENT, {
      transactionIdentifier: 'transaction',
      paymentData: '{"token":"payment-data"}',
      billingContact: 'not json',
      shippingContact: '',
      paymentMethod: {},
    });

    const response = await promise;
    expect(response.details.paymentData).toEqual({token: 'payment-data'});
    expect(response.details.billingContact).toBe(null);
    expect(response.details.shippingContact).toBe(null);
  });

  it('notifies the shipping listeners with an update event', async () => {
    const request = createRequest(detailsWithShipping());
    const onAddressChange = jest.fn();
    const onOptionChange = jest.fn();
    const boundAddressChange = request.addEventListener('shippingaddresschange', onAddressChange);
    const boundOptionChange = request.addEventListener('shippingoptionchange', onOptionChange);
    expect(typeof boundAddressChange).toBe('function');
    expect(typeof boundOptionChange).toBe('function');
    expect(request.addEventListener('merchantvalidation', jest.fn())).toBeUndefined();
    const promise = request.show();

    // Apple Pay reports the selected address when the sheet is initialized.
    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_ADDRESS_CHANGE_EVENT, address());
    expect(onAddressChange).not.toHaveBeenCalled();

    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_ADDRESS_CHANGE_EVENT, address());
    expect(request.shippingAddress).toEqual(address());
    expect(onAddressChange).toHaveBeenCalledTimes(1);
    expect(onAddressChange.mock.calls[0][0].name).toBe('shippingaddresschange');
    expect(onAddressChange.mock.calls[0][0].target).toBe(request);

    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_OPTION_CHANGE_EVENT, {selectedShippingOptionId: 'standard'});
    expect(request.shippingOption).toBe('standard');
    expect(onOptionChange).toHaveBeenCalledTimes(1);
    expect(onOptionChange.mock.calls[0][0].name).toBe('shippingoptionchange');
    expect(onOptionChange.mock.calls[0][0].target).toBe(request);

    // The user can still accept the payment.
    await acceptAndAwait(promise);
  });

  it('does not fail when shipping changes and no listener was registered', async () => {
    const request = createRequest(detailsWithShipping());
    const promise = request.show();

    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_ADDRESS_CHANGE_EVENT, address());
    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_ADDRESS_CHANGE_EVENT, address());
    reactNative.__emit(loaded.constants.INTERNAL_SHIPPING_OPTION_CHANGE_EVENT, {selectedShippingOptionId: 'standard'});

    expect(request.shippingAddress).toEqual(address());
    expect(request.shippingOption).toBe('standard');
    await acceptAndAwait(promise);
  });

  it('rejects show when the user dismisses the Apple Pay sheet', async () => {
    const promise = showAndEmit(loaded, createRequest(), loaded.constants.USER_DISMISS_EVENT);

    await expect(promise).rejects.toThrow('AbortError');
    expect(reactNative.DeviceEventEmitter.removeSubscription).toHaveBeenCalledTimes(4);
  });

  it('rejects show when the gateway tokenization fails', async () => {
    const promise = showAndEmit(loaded, createRequest(), loaded.constants.GATEWAY_ERROR_EVENT, {
      error: 'gateway exploded',
    });

    const error = await promise.catch(e => e);
    expect(error).toBeInstanceOf(loaded.errors.GatewayError);
    expect(error.message).toBe('gateway exploded');
  });

  it('rejects show when the sheet cannot be presented and allows show only once', async () => {
    native.show.mockImplementation(callback => callback('native error'));
    const request = createRequest();

    await expect(request.show()).rejects.toBe('native error');
    await expect(request.show()).rejects.toThrow('InvalidStateError');
  });

  it('ignores native events that arrive before show is called', () => {
    const request = createRequest();
    expect(request._handleUserAccept({transactionIdentifier: 'Simulated Identifier'})).toBeUndefined();
    expect(request._handleGatewayError({error: 'gateway exploded'})).toBeUndefined();
  });

  it('closes the request and resolves to undefined when abort succeeds', async () => {
    const request = createRequest();
    const showPromise = request.show();

    await expect(request.abort()).resolves.toBeUndefined();

    expect(native.abort).toHaveBeenCalledWith(expect.any(Function));
    expect(request._state).toBe('closed');
    await expect(showPromise).rejects.toThrow('AbortError');
    expect(reactNative.DeviceEventEmitter.removeSubscription).toHaveBeenCalledTimes(4);
  });

  it('rejects abort when the sheet cannot be dismissed', async () => {
    native.abort.mockImplementation(callback => callback('native error'));
    const request = createRequest();
    const showPromise = request.show();
    showPromise.catch(() => {});

    await expect(request.abort()).rejects.toThrow('InvalidStateError');
    expect(request._state).toBe('interactive');
  });

  it('reports whether Apple Pay is available', async () => {
    const request = createRequest();
    expect(await request.canMakePayments()).toBe(true);
    native.canMakePayments = false;
    expect(await request.canMakePayments()).toBe(false);
  });

  it('checks the available networks through the native module', async () => {
    native.canMakePaymentsUsingNetworks.mockImplementation((networks, callback) => callback(null, true));
    expect(await PaymentRequest.canMakePaymentsUsingNetworks(['visa'])).toBe(true);
    expect(native.canMakePaymentsUsingNetworks).toHaveBeenCalledWith(['visa'], expect.any(Function));
  });
});

describe('PaymentRequest on Android', () => {
  let loaded;
  let PaymentRequest;
  let native;
  let reactNative;

  beforeEach(() => {
    loaded = load('android');
    PaymentRequest = loaded.PaymentRequest;
    native = loaded.reactNative.NativeModules.ReactNativePayments;
    reactNative = loaded.reactNative;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  it('does not create a native request when the request is constructed', () => {
    const request = new PaymentRequest([androidPay], details(), {requestShipping: true});
    expect(request.id).toBe('order');
    expect(request.shippingAddress).toBe(null);
    expect(request.shippingOption).toBe(null);
    expect(request.shippingType).toBe(null);
    expect(native.createPaymentRequest).not.toHaveBeenCalled();
  });

  it('rejects method data without Android Pay', () => {
    expect(() => new PaymentRequest([applePay], details())).toThrow('The payment method is not supported');
  });

  it('shows Android Pay with the method data and stringified details', async () => {
    const options = {requestShipping: true};
    const request = new PaymentRequest([androidPay], details(), options);
    native.show.mockImplementation((method, requestDetails, showOptions, reject, resolve) => resolve('ignored'));

    const promise = request.show();

    expect(request._state).toBe('interactive');
    expect(native.show).toHaveBeenCalledWith(
      androidPay.data,
      {total: normalizedTotal()},
      options,
      expect.any(Function),
      expect.any(Function),
    );
    expect(console.log).toHaveBeenCalledWith(['ignored']);

    // Like on iOS, the request resolves once the user accepts.
    reactNative.__emit(loaded.constants.USER_ACCEPT_EVENT, {googleTransactionId: 'transaction'});
    await expect(promise).resolves.toBeInstanceOf(loaded.PaymentResponse);
  });

  it('resolves show with the Android Pay response and can load the full wallet', async () => {
    const request = new PaymentRequest([androidPay], details(), {requestShipping: true, requestPayerEmail: true});
    const promise = showAndEmit(loaded, request, loaded.constants.USER_ACCEPT_EVENT, {
      googleTransactionId: 'transaction',
      payerEmail: 'ada@example.com',
      paymentDescription: 'Visa •••• 1111',
      shippingAddress: address(),
    });

    const response = await promise;
    expect(response).toBeInstanceOf(loaded.PaymentResponse);
    expect(response.requestId).toBe('order');
    expect(response.methodName).toBe('android-pay');
    expect(response.shippingAddress).toEqual(address());
    expect(response.shippingOption).toBe(null);
    expect(response.payerName).toBe(null);
    expect(response.payerPhone).toBe(null);
    expect(response.payerEmail).toBe('ada@example.com');
    expect(response.details.googleTransactionId).toBe('transaction');
    expect(response.details.paymentDescription).toBe('Visa •••• 1111');

    native.getFullWalletAndroid.mockImplementation((id, method, requestDetails, reject, resolve) =>
      resolve('{"id":"wallet"}'),
    );
    await expect(response.details.getPaymentToken()).resolves.toEqual({
      serializedPaymentToken: '{"id":"wallet"}',
      paymentToken: {id: 'wallet'},
      serializedPaymenToken: '{"id":"wallet"}',
      paymenToken: {id: 'wallet'},
    });
    expect(native.getFullWalletAndroid).toHaveBeenCalledWith(
      'transaction',
      androidPay.data,
      {total: normalizedTotal()},
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('leaves the shipping address and payer email empty when they were not requested', async () => {
    const request = new PaymentRequest([androidPay], details());
    const promise = showAndEmit(loaded, request, loaded.constants.USER_ACCEPT_EVENT, {
      googleTransactionId: 'transaction',
      paymentDescription: 'Visa •••• 1111',
      shippingAddress: address(),
      payerEmail: 'ada@example.com',
    });

    const response = await promise;
    expect(response.shippingAddress).toBe(null);
    expect(response.payerEmail).toBe(null);
  });

  it('rejects show when Android Pay fails', async () => {
    native.show.mockImplementation((method, requestDetails, options, reject) => reject('native error'));
    const request = new PaymentRequest([androidPay], details());

    await expect(request.show()).rejects.toBe('native error');
  });

  it('resolves abort to undefined and closes the request', async () => {
    const request = new PaymentRequest([androidPay], details());
    const showPromise = request.show();

    await expect(request.abort()).resolves.toBeUndefined();

    expect(native.abort).not.toHaveBeenCalled();
    expect(request._state).toBe('closed');
    await expect(showPromise).rejects.toThrow('AbortError');
    expect(reactNative.DeviceEventEmitter.removeSubscription).toHaveBeenCalledTimes(2);
  });

  it('reports whether Android Pay is available', async () => {
    native.canMakePayments = jest.fn((method, reject, resolve) => resolve());
    const request = new PaymentRequest([androidPay], details());

    expect(await request.canMakePayments()).toBe(true);
    expect(native.canMakePayments).toHaveBeenCalledWith(androidPay.data, expect.any(Function), expect.any(Function));

    native.canMakePayments.mockImplementation((method, reject) => reject('native error'));
    await expect(request.canMakePayments()).rejects.toBe('native error');
  });

  it('cannot check card networks', async () => {
    expect(await PaymentRequest.canMakePaymentsUsingNetworks(['visa'])).toBe(false);
  });
});

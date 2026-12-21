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

const methodData = {merchantId: 'merchant-id'};
const details = {id: 'order', total: {label: 'Total', amount: {currency: 'USD', value: '1.00'}}};
const options = {requestShipping: true};

// `NativeModules.ReactNativePayments` is the iOS / Android native module.
function loadWithNativeModule(os) {
  const ReactNativePayments = {
    supportedGateways: ['stripe', 'braintree'],
    canMakePayments: jest.fn(),
    canMakePaymentsUsingNetworks: jest.fn(),
    createPaymentRequest: jest.fn(),
    handleDetailsUpdate: jest.fn(),
    show: jest.fn(),
    abort: jest.fn(),
    complete: jest.fn(),
    getFullWalletAndroid: jest.fn(),
  };
  const loaded = loadPlatform(os, {NativeModules: {ReactNativePayments}});
  return Object.assign(loaded, {ReactNativePayments});
}

describe('NativeBridge on HarmonyOS', () => {
  it('reports no gateways when the native module is missing', () => {
    const {NativePayments} = loadPlatform('harmony');
    expect(NativePayments.supportedGateways).toEqual([]);
  });

  it('treats a missing TurboModuleRegistry or method data as unavailable', async () => {
    const {NativePayments} = loadPlatform('harmony', {TurboModuleRegistry: undefined});
    expect(await NativePayments.canMakePayments({orderStr: 'order'})).toBe(false);
    expect((await NativePayments.show({orderStr: 'order'}, details).catch(e => e)).message).toContain('NotSupportedError');
    expect(NativePayments.supportedGateways).toEqual([]);
  });

  it('does not call Payment Kit when the method data is missing', async () => {
    const {NativePayments, reactNative} = loadPlatform('harmony');
    const module = {isAvailable: jest.fn(() => Promise.resolve(true)), pay: jest.fn(() => Promise.resolve('submitted'))};
    reactNative.TurboModuleRegistry.get.mockReturnValue(module);

    expect(await NativePayments.canMakePayments(undefined)).toBe(false);
    expect(await NativePayments.canMakePayments(null)).toBe(false);
    await expect(NativePayments.show(undefined, details, {})).rejects.toThrow('NotSupportedError');
    expect(module.isAvailable).not.toHaveBeenCalled();
    expect(module.pay).not.toHaveBeenCalled();
  });
});

describe('NativeBridge on iOS', () => {
  let NativePayments;
  let ReactNativePayments;

  beforeEach(() => {
    ({NativePayments, ReactNativePayments} = loadWithNativeModule('ios'));
  });

  it('exposes the gateways supported by the native module', () => {
    expect(NativePayments.supportedGateways).toEqual(['stripe', 'braintree']);
  });

  it('resolves canMakePayments with the native constant', async () => {
    ReactNativePayments.canMakePayments = true;
    expect(await NativePayments.canMakePayments(methodData)).toBe(true);
    ReactNativePayments.canMakePayments = false;
    expect(await NativePayments.canMakePayments(methodData)).toBe(false);
  });

  it('resolves canMakePaymentsUsingNetworks with the native result', async () => {
    ReactNativePayments.canMakePaymentsUsingNetworks.mockImplementation((networks, callback) => callback(null, true));
    expect(await NativePayments.canMakePaymentsUsingNetworks(['visa'])).toBe(true);
    ReactNativePayments.canMakePaymentsUsingNetworks.mockImplementation((networks, callback) => callback(null, false));
    expect(await NativePayments.canMakePaymentsUsingNetworks(['visa'])).toBe(false);
    expect(ReactNativePayments.canMakePaymentsUsingNetworks).toHaveBeenCalledWith(['visa'], expect.any(Function));
  });

  it('forwards createPaymentRequest to the native module', async () => {
    ReactNativePayments.createPaymentRequest.mockImplementation((m, d, o, callback) => callback(null));
    await expect(NativePayments.createPaymentRequest(methodData, details, options)).resolves.toBeUndefined();
    expect(ReactNativePayments.createPaymentRequest).toHaveBeenCalledWith(methodData, details, options, expect.any(Function));
  });

  it('passes an empty options object to createPaymentRequest by default', async () => {
    ReactNativePayments.createPaymentRequest.mockImplementation((m, d, o, callback) => callback(null));
    await NativePayments.createPaymentRequest(methodData, details);
    expect(ReactNativePayments.createPaymentRequest.mock.calls[0][2]).toEqual({});
  });

  it('rejects createPaymentRequest when the native module fails', async () => {
    ReactNativePayments.createPaymentRequest.mockImplementation((m, d, o, callback) => callback('native error'));
    await expect(NativePayments.createPaymentRequest(methodData, details, options)).rejects.toBe('native error');
  });

  it('forwards handleDetailsUpdate to the native module', async () => {
    ReactNativePayments.handleDetailsUpdate.mockImplementation((d, callback) => callback(null));
    await expect(NativePayments.handleDetailsUpdate(details)).resolves.toBeUndefined();
    expect(ReactNativePayments.handleDetailsUpdate).toHaveBeenCalledWith(details, expect.any(Function));
  });

  it('rejects handleDetailsUpdate when the native module fails', async () => {
    ReactNativePayments.handleDetailsUpdate.mockImplementation((d, callback) => callback('native error'));
    await expect(NativePayments.handleDetailsUpdate(details)).rejects.toBe('native error');
  });

  it('forwards show to the native module', async () => {
    ReactNativePayments.show.mockImplementation(callback => callback(null, 'payment-token'));
    await expect(NativePayments.show(methodData, details, options)).resolves.toBe(true);
    expect(ReactNativePayments.show).toHaveBeenCalledWith(expect.any(Function));
  });

  it('passes an empty options object to show by default', async () => {
    ReactNativePayments.show.mockImplementation(callback => callback(null, 'payment-token'));
    await NativePayments.show(methodData, details);
    expect(ReactNativePayments.show).toHaveBeenCalledWith(expect.any(Function));
  });

  it('rejects show when the native sheet cannot be presented', async () => {
    ReactNativePayments.show.mockImplementation(callback => callback('native error'));
    await expect(NativePayments.show(methodData, details, options)).rejects.toBe('native error');
  });

  it('forwards abort to the native module', async () => {
    ReactNativePayments.abort.mockImplementation(callback => callback(null));
    await expect(NativePayments.abort()).resolves.toBe(true);
    ReactNativePayments.abort.mockImplementation(callback => callback('native error'));
    await expect(NativePayments.abort()).rejects.toBe('native error');
  });

  it('forwards complete to the native module', async () => {
    ReactNativePayments.complete.mockImplementation((paymentStatus, callback) => callback(null));
    await expect(NativePayments.complete('success')).resolves.toBe(true);
    expect(ReactNativePayments.complete).toHaveBeenCalledWith('success', expect.any(Function));
    ReactNativePayments.complete.mockImplementation((paymentStatus, callback) => callback('native error'));
    await expect(NativePayments.complete('success')).rejects.toBe('native error');
  });

  it('rejects getFullWalletAndroid because it is Android only', async () => {
    await expect(NativePayments.getFullWalletAndroid('transaction', methodData, details)).rejects.toThrow(
      'This method is only available on Android.',
    );
    expect(ReactNativePayments.getFullWalletAndroid).not.toHaveBeenCalled();
  });
});

describe('NativeBridge on Android', () => {
  let NativePayments;
  let ReactNativePayments;

  beforeEach(() => {
    ({NativePayments, ReactNativePayments} = loadWithNativeModule('android'));
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  it('supports gateways out of the gate', () => {
    expect(NativePayments.supportedGateways).toEqual(['stripe', 'braintree']);
  });

  it('resolves canMakePayments through the native callback', async () => {
    ReactNativePayments.canMakePayments.mockImplementation((m, reject) => reject('native error'));
    await expect(NativePayments.canMakePayments(methodData)).rejects.toBe('native error');
    ReactNativePayments.canMakePayments.mockImplementation((m, reject, resolve) => resolve());
    await expect(NativePayments.canMakePayments(methodData)).resolves.toBe(true);
    expect(ReactNativePayments.canMakePayments.mock.calls[1][0]).toBe(methodData);
  });

  it('resolves canMakePaymentsUsingNetworks to false', async () => {
    await expect(NativePayments.canMakePaymentsUsingNetworks(['visa'])).resolves.toBe(false);
  });

  it('resolves createPaymentRequest, handleDetailsUpdate and complete without native calls', async () => {
    await expect(NativePayments.createPaymentRequest(methodData, details, options)).resolves.toBeUndefined();
    await expect(NativePayments.handleDetailsUpdate(details)).resolves.toBeUndefined();
    await expect(NativePayments.complete('success')).resolves.toBeUndefined();
    expect(ReactNativePayments.createPaymentRequest).not.toHaveBeenCalled();
    expect(ReactNativePayments.handleDetailsUpdate).not.toHaveBeenCalled();
    expect(ReactNativePayments.complete).not.toHaveBeenCalled();
  });

  it('shows Android Pay when show is called', async () => {
    ReactNativePayments.show.mockImplementation((m, d, o, reject, resolve) => resolve('ignored'));
    await expect(NativePayments.show(methodData, details, options)).resolves.toBe(true);
    expect(ReactNativePayments.show).toHaveBeenCalledWith(methodData, details, options, expect.any(Function), expect.any(Function));
    expect(console.log).toHaveBeenCalledWith(['ignored']);
  });

  it('passes an empty options object to show by default', async () => {
    ReactNativePayments.show.mockImplementation((m, d, o, reject, resolve) => resolve('ignored'));
    await NativePayments.show(methodData, details);
    expect(ReactNativePayments.show.mock.calls[0][2]).toEqual({});
  });

  it('rejects show when Android Pay fails', async () => {
    ReactNativePayments.show.mockImplementation((m, d, o, reject) => reject('native error'));
    await expect(NativePayments.show(methodData, details, options)).rejects.toBe('native error');
  });

  it('resolves abort without a native call', async () => {
    await expect(NativePayments.abort()).resolves.toBeUndefined();
    expect(ReactNativePayments.abort).not.toHaveBeenCalled();
  });

  it('resolves getFullWalletAndroid with the parsed and the serialized payment token', async () => {
    ReactNativePayments.getFullWalletAndroid.mockImplementation((id, m, d, reject, resolve) => resolve('{"id":"wallet"}'));
    await expect(NativePayments.getFullWalletAndroid('transaction', methodData, details)).resolves.toEqual({
      serializedPaymentToken: '{"id":"wallet"}',
      paymentToken: {id: 'wallet'},
      serializedPaymenToken: '{"id":"wallet"}',
      paymenToken: {id: 'wallet'},
    });
    expect(ReactNativePayments.getFullWalletAndroid).toHaveBeenCalledWith('transaction', methodData, details, expect.any(Function), expect.any(Function));
  });

  it('rejects getFullWalletAndroid when the full wallet cannot be loaded', async () => {
    ReactNativePayments.getFullWalletAndroid.mockImplementation((id, m, d, reject) => reject('native error'));
    await expect(NativePayments.getFullWalletAndroid('transaction', methodData, details)).rejects.toBe('native error');
  });
});

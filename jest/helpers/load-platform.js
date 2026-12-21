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

// `Platform.OS` is read once when `js/` modules are evaluated, so each platform
// needs its own module registry. `overrides` replace individual `react-native`
// exports (for example `{TurboModuleRegistry: undefined}`).
function createReactNative(os, overrides = {}) {
  const listeners = [];

  const DeviceEventEmitter = {
    addListener: jest.fn((event, handler) => {
      const subscription = {remove: jest.fn()};
      listeners.push({event, handler, subscription});
      return subscription;
    }),
    removeSubscription: jest.fn(),
  };

  const reactNative = {
    Platform: {OS: os},
    NativeModules: {},
    TurboModuleRegistry: {get: jest.fn(), getEnforcing: jest.fn()},
    DeviceEventEmitter,
    requireNativeComponent: jest.fn(),
    ...overrides,
  };

  reactNative.__emit = (event, payload) => {
    listeners.filter(listener => listener.event === event).forEach(listener => listener.handler(payload));
  };

  return reactNative;
}

function loadPlatform(os, overrides = {}) {
  const reactNative = createReactNative(os, overrides);
  const React = {
    Component: class {
      constructor(props) {
        this.props = props || {};
      }
    },
    createElement: jest.fn((type, props) => ({type, props})),
  };

  const loaded = {os, reactNative, React};

  // The registry is reset instead of using `jest.isolateModules`, because the
  // library also requires modules while a test runs (after the isolate ended).
  jest.resetModules();
  jest.doMock('react-native', () => reactNative);
  jest.doMock('react', () => React);

  loaded.PaymentRequest = require('../../js/PaymentRequest').default;
  loaded.PaymentResponse = require('../../js/PaymentRequest/PaymentResponse').default;
  loaded.NativePayments = require('../../js/NativeBridge').default;
  loaded.ApplePayButton = require('../../js').ApplePayButton;
  loaded.constants = require('../../js/PaymentRequest/constants');
  loaded.helpers = require('../../js/PaymentRequest/helpers');
  loaded.errors = require('../../js/PaymentRequest/errors');

  return loaded;
}

module.exports = {loadPlatform};

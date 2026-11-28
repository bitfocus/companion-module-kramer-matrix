// configFields.js

const {
    Regex,
} = require("@companion-module/base");
const p2000 = require('./protocol2000')

module.exports = {

    /**
     * Return config fields for web config.
     *
     * @returns      The config fields for the module
     */
    getConfigFields() {
        return [
            {
                type: "static-text",
                id: "info",
                width: 12,
                label: "Information",
                value:
                    "This module works with Kramer matrices using Protocol 2000 and Protocol 3000. " +
                    "Check your matrices' manual to confirm which protocol is supported.",
            },

            {
                type: "textinput",
                id: "host",
                label: "Target IP",
                width: 6,
                regex: Regex.IP,
            },

            {
                type: "dropdown",
                id: "protocol",
                label: "Protocol",
                default: p2000.PROTOCOL_3000,
                width: 6,
                choices: [
                    { id: p2000.PROTOCOL_2000, label: "Protocol 2000" },
                    { id: p2000.PROTOCOL_3000, label: "Protocol 3000" },
                ],
            },

            {
                type: "dropdown",
                id: "connectionProtocol",
                label: "TCP/UDP",
                default: p2000.CONNECT_TCP,
                width: 4,
                choices: [
                    { id: p2000.CONNECT_TCP, label: "TCP" },
                    { id: p2000.CONNECT_UDP, label: "UDP" },
                ],
            },

            {
                type: "textinput",
                id: "port",
                label: "Port number",
                default: "5000",
                width: 4,
                regex: Regex.PORT
            },

            {
                type: "static-text",
                id: "info",
                width: 12,
                label: "Counts",
                value: "Set the number of inputs, outputs, and presets the matrix supports. Leave a field blank to auto-detect their values."
            },

            {
                type: "textinput",
                id: "inputCount",
                label: "Input count",
                default: '0',
                width: 4,
                regex: "/^\\d*$/",
            },

            {
                type: "textinput",
                id: "outputCount",
                label: "Output count",
                default: '0',
                width: 4,
                regex: "/^\\d*$/",
            },

            {
                type: "textinput",
                id: "setupsCount",
                label: "Preset count",
                default: '0',
                width: 4,
                regex: "/^\\d*$/",
            },

            // Imported from pr/13 but not yet released. The functionality looks specific to 
            // Kramer TailorMade matrix. If explicitly requested can it later be released.
            // {
            //     type: "checkbox",
            //     id: "disableAudio",
            //     label: "Disable Audio",
            //     width: 3,
            //     default: false,
            // },

            {
                type: 'static-text',
                id: 'hr1',
                width: 12,
                label: ' ',
                value: '<hr />',
                isVisible: (options) => { return (options.protocol == "3000"); },
            },

            {
                type: "static-text",
                id: "info_customize",
                width: 12,
                label: "Customize commands",
                value:
                    "Different matrices may use different commands. Customize them here. Leave default if unsure.",
                isVisible: (options) => { return (options.protocol == "3000"); },
            },

            {
                type: "dropdown",
                id: "customizeRoute",
                label: "Route command",
                default: p2000.ROUTE_VID,
                width: 5,
                choices: [
                    { id: p2000.ROUTE_ROUTE, label: "#ROUTE" },
                    { id: p2000.ROUTE_VID, label: "#VID" },
                ],
                isVisible: (options) => { return (options.protocol == "3000"); },
            },

            {
                type: "dropdown",
                id: "customizeDisconnect",
                label: "Disconnect parameter",
                default: p2000.DISCONNECT_0,
                width: 7,
                choices: [
                    { id: p2000.DISCONNECT_0, label: "0 (most common)" },
                    { id: p2000.DISCONNECT_INP1, label: "Number of inputs +1" },
                ],
                isVisible: (options) => { return (options.protocol == "3000"); },
            },

            // Imported from pr/13 but not yet released. The functionality looks specific to 
            // Kramer TailorMade matrix. If explicitly requested can it later be released.
            // {
            //     type: 'static-text',
            //     id: 'hr2',
            //     width: 12,
            //     label: ' ',
            //     value: '<hr />',
            //     isVisible: (options) => { return (options.protocol == "2000"); },
            // },

            // {
            //     type: 'static-text',
            //     id: 'info_assignation',
            //     width: 12,
            //     label: 'Assignation file',
            //     value: 'An assignation file is used to assign names for sources and destinations for a Kramer TailorMade.',
            //     isVisible: (options) => { return (options.protocol == "2000"); },
            // },

            // {
            //     type: "textinput",
            //     id: "assignations",
            //     isVisible: (options) => { return (options.protocol == "2000"); },
            //     width: 12
            // },

            {
                type: 'static-text',
                id: 'hr4',
                width: 12,
                label: ' ',
                value: '<hr />',
            },

            {
                type: "checkbox",
                id: "timingSettings",
                label: "Advanced message timing settings",
                width: 12,
                default: false,
            },

            {
                type: "number",
                id: "responseTimeout",
                label: "Timeout waiting for response before next attempt (in ms)",
                isVisible: (options) => { return options.timingSettings; },
                default: 400
            },

            {
                type: "number",
                id: "messageTimeout",
                label: "Timeout for next message after receiving response (in ms)",
                isVisible: (options) => { return options.timingSettings; },
                default: 50
            },

            {
                type: "number",
                id: "maxAttempts",
                label: "Max attempts before error",
                isVisible: (options) => { return options.timingSettings; },
                default: 3
            },

        ];
    },


}
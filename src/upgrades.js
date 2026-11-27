// upgrades.js

const p2000 = require('./protocol2000')

module.exports = [
    /*
     * Place your upgrade scripts here
     * Remember that once it has been added it cannot be removed!
     */

    // function (context, props) {
    // 	return {
    // 		updatedConfig: null,
    // 		updatedActions: [],
    // 		updatedFeedbacks: [],
    // 	}
    // },

    // Position 0 — v2.2.0 placeholder (do not remove or reorder)
    // Configuration parameters added and changed.
    function v2_2_0(context, props) {
        const result = {
            updatedConfig: props.config,
            updatedActions: [],
            updatedFeedbacks: [],
        }
        console.log('Running pre 2.2.0 -> 2.2.0 Upgrade.')

        // // set connection protocol
        // if (typeof props.config.connectionProtocol == 'undefined') {
        //     result.updatedConfig.connectionProtocol = p2000.CONNECT_TCP
        // }

        // // Customize route command
        // if (typeof props.config.customizeRoute == 'undefined') {
        //     result.updatedConfig.customizeRoute = p2000.ROUTE_VID
        // }

        // // Customize disconnect command
        // if (typeof props.config.customizeDisconnect == 'undefined') {
        //     result.updatedConfig.customizeDisconnect = p2000.DISCONNECT_0
        // }

        // set port
        //if (!props.config.port) {
            if (props.config.connectionProtocol == p2000.CONNECT_TCP) {
                result.updatedConfig.port = 5000
            } else if (props.config.connectionProtocol == p2000.CONNECT_UDP) {
                result.updatedConfig.port = 50000
            }
        //}

        // disable audio
        //if (typeof props.config.disableAudio == "undefined") {
            result.updatedConfig.disableAudio = false
        //}

        // Advanced network settings
        //if (typeof props.config.timingSettings == "undefined") {
            result.updatedConfig.timingSettings = false
        //}

        // Timeout response
        //if (typeof props.config.responseTimeout == "undefined") {
            result.updatedConfig.responseTimeout = 300
        //}

        // Timeout message
        //if (typeof props.config.messageTimeout == "undefined") {
            result.updatedConfig.messageTimeout = 50
        //}

        // Number of attempts
        //if (typeof props.config.maxAttempts == "undefined") {
            result.updatedConfig.maxAttempts = 3
        //}

        return result
    },

    // more will be added here later
]
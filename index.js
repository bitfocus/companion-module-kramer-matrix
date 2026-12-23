const {
  InstanceBase,
  Regex,
  runEntrypoint,
  UDPHelper,
  TCPHelper,
} = require("@companion-module/base");

class KramerInstance extends InstanceBase {
  constructor(internal) {
    super(internal);
  }

  // Decimal codes for the instructions supported by Kramer Matrix (Protocol 2000).
  // See https://kramerav.com/support/download.asp?f=35567
  // See https://kramerav.com/downloads/protocols/protocol_2000_rev0_51.pdf
  SWITCH_VIDEO = 1;
  SWITCH_AUDIO = 2;
  STORE_SETUP = 3;
  RECALL_SETUP = 4;
  FRONT_PANEL = 30;
  DEFINE_MACHINE = 62;

  ERROR_2000 = 80; // ERROR / BUSY
  ERROR_3000 = "ERR"; // ERR XX

  CAPS_VIDEO_INPUTS = 1;
  CAPS_VIDEO_OUTPUTS = 2;
  CAPS_SETUPS = 3;

  //  Define the protocols this module may support:
  PROTOCOL_2000 = "2000";
  PROTOCOL_3000 = "3000";

  //  Define the connection protocols this module will use:
  CONNECT_TCP = "TCP";
  CONNECT_UDP = "UDP";

  // Define the possible Protocol 3000 commands to route video:
  ROUTE_ROUTE = "ROUTE"; // e.g. VP-440
  ROUTE_VID = "VID"; // e.g. VS-44HN

  // Define the possible parameters to disconnect an output:
  DISCONNECT_0 = "0";
  DISCONNECT_INP1 = "+1";

  // Protocol 2000: The most significant bit for bytes 2-4 must be 1. Adding 128 to
  //  each of those bytes accomplishes this.
  MSB = 128;

  // A promise that's resolved when the socket connects to the matrix.
  PromiseConnected = null;

  // The number of capabilities we're waiting responses for before saving the config.
  capabilityWaitingResponsesCounter = 0;

  // Model
  matrixModel = null;

  /**
   * Initializes the module and try to detect capabilities.
   */
  async init(config) {
    this.config = config;
    this.updateStatus("ok");
    this.actions();

    // TODO: Convert this to the new upgrade infrastructure!
    //
    let configUpgraded = false;

    // These config options were adding in version 1.2.0 of this module.
    // Set the defaults if not set:

    if (this.config.connectionProtocol === undefined) {
      this.config.connectionProtocol = this.CONNECT_TCP;
      configUpgraded = true;
    }

    if (this.config.customizeRoute === undefined) {
      this.config.customizeRoute = this.ROUTE_VID;
      configUpgraded = true;
    }

    if (this.config.customizeDisconnect === undefined) {
      this.config.customizeDisconnect = this.DISCONNECT_0;
      configUpgraded = true;
    }

    if (configUpgraded) {
      this.saveConfig(this.config);
    }

    this.init_connection();
  }

  /**
   * The user updated the config.
   *
   * @param config         The new config object
   */
  async configUpdated(config) {
    this.log('debug', 'Updating config');

    // Reconnect to the matrix if the host IP, Kramer protocol or transport protocol changed
    if (
      this.config.host !== config.host ||
      this.config.protocol !== config.protocol ||
      this.config.connectionProtocol !== config.connectionProtocol ||
      this.isConnected() === false
    ) {
      // Have to set the new host IP/protocol before making the connection.
      this.config.host = config.host;
      this.config.protocol = config.protocol;
      this.config.connectionProtocol = config.connectionProtocol;
      this.log('debug', 'Reconnecting');
      this.init_connection();  // TODO: Await needs to be added for the detectCapabilities to work
    } else {
      this.log('debug', 'Connection unchanged');
    }

    this.config = config;

    // If any of the values are '0' then attempt to auto-detect:
    let detectCapabilities = [];
    if ((this.config.inputCount == undefined || this.config.inputCount == '')) {
      detectCapabilities.push(this.CAPS_VIDEO_INPUTS);
    }
    if ((this.config.outputCount == undefined || this.config.outputCount == '')) {
      detectCapabilities.push(this.CAPS_VIDEO_OUTPUTS);
    }
    if ((this.config.setupsCount == undefined || this.config.setupsCount == '')) {
      detectCapabilities.push(this.CAPS_SETUPS);
    }

    if (this.PromiseConnected !== null) {
      this.PromiseConnected.then(() => {
        if (detectCapabilities.length !== 0) {
          // Once connected, check the capabilities of the matrix if needed.
          this.detectCapabilities(detectCapabilities);
		    }
      }).catch((_) => {
        // Error while connecting. The error message is already logged, but Node requires
        //  the rejected promise to be handled.
      });
    }

    // Rebuild the actions to reflect the capabilities we have.
    this.actions();
  }


  /**
   * Detects the number of inputs/outputs of the matrix.
   *
   * @param detectCapabilities     An array of capabilities to detect from the matrix
   */
  detectCapabilities(detectCapabilities) {
    this.log('debug', 'Detecting Capabilities: ' + detectCapabilities.length);
    // Reset the counter
    this.capabilityWaitingResponsesCounter = 0;

    if (detectCapabilities.length === 0) {
      // No capabilities to detect.
      return;
    }

    for (let i = 0; i < detectCapabilities.length; i++) {
      // Ask the matrix to define its capabilities for anything unknown.
      let cmd = this.makeCommand(this.DEFINE_MACHINE, detectCapabilities[i], 1);

      // Increment the counter to show we're waiting for a response from a capability.
      this.capabilityWaitingResponsesCounter++;
      
      this.sendData(cmd);
    }
  }


  /**
   * Request matrix information.
   */
  requestMatrixInformation() {

      switch (this.config.protocol) {
        case this.PROTOCOL_2000:
          // No matrix information is currently requested from a Protocol 2000 device
          break;

        case this.PROTOCOL_3000:
          // Matrix information requested from a Protocol 3000 device:
          // MODEL?
          // VERSION?
          // PROT-VER?
          // NB: Consecutive Kramer Protocol 3000 commands require 200 ms between commands.

          let cmd = "#MODEL?\r";
          this.sendData(cmd);

          //cmd = "#VERSION?\r";
          //this.sendData(cmd);

          //cmd = "#PROT-VER?\r";
          //this.sendData(cmd);

          break;
      }

  }


  /**
   * Send a command to the connected matrix
   * @param data     The data (command) to be sent to the connected matrix
   */
  sendData(data) {
    // logging data
    this.logSendData(data);

    // sending data
    try {
      this.socket.send(data);
    } catch (error) {
      this.log("error", `${error}`);
    }
  }


  /**
   * Logs the protocol 2000 or 3000 data in readable format.
   *
   * @param data     The data to be sent
   */
  logSendData(data) {
    switch (this.config.protocol) {
      case this.PROTOCOL_2000:
        let hexMes = "";
        for (let i = 0; i < 3; i++) {
          hexMes += (data[i].toString(16) + ',');
        }
        hexMes += data[3].toString(16);
        this.log('debug', 'TXD Protocol 2000: ' + hexMes);

        break;

      case this.PROTOCOL_3000:
        this.log("debug", `TXD Protocol 3000: ${data}`);

        break;
    }
  }


  /**
   * Connect to the matrix over TCP port 5000 or UDP port 50000.
   */
  init_connection() {
    if (this.socket !== undefined) {
      this.socket.destroy();
      delete this.socket;
    }

    if (!this.config.host) {
      return;
    }

    this.updateStatus("connecting");

    this.log("debug", `Host: ${this.config.host}, Kramer Protocol: ${this.config.protocol}, Transport Protocol: ${this.config.connectionProtocol}`);

    this.PromiseConnected = new Promise((resolve, reject) => {
      switch (this.config.connectionProtocol) {
        case this.CONNECT_TCP:
          this.log("info", `Connecting to ${this.config.host} via ${this.config.connectionProtocol} on port 5000`);
          this.socket = new TCPHelper(this.config.host, 5000, {
            reconnect_interval: 5000,
          });
          break;

        case this.CONNECT_UDP:
          this.log("info", `Connecting to ${this.config.host} via ${this.config.connectionProtocol} on port 50000`);
          this.socket = new UDPHelper(this.config.host, 50000);
          this.updateStatus("ok");
          this.log("info", "Connected (UDP) - OK");

          // Request Matrix information when the UDP connection has been established.
          this.requestMatrixInformation();
          break;
      }

      this.socket.on("error", (err) => {
        if (this.currentStatus !== "error") {
          // Only log the error if the module isn't already in this state.
          // This is to prevent spamming the log during reconnect failures.
          this.updateStatus("connection_failure", err.message);
          this.log("error", `Network error: ${err.message}`);
        }

        reject(err);
      });

      this.socket.on("connect", () => {
        // This event only fires for TCP connections.
        this.updateStatus("ok");
        this.log("info", "Connected (TCP) - OK");
        resolve();

        // Request Matrix information when the TCP connection has been established.
        this.requestMatrixInformation();
      });

      if (this.config.connectionProtocol === this.CONNECT_UDP) {
        // Auto-resolve the promise if this is a UDP connection.
        resolve();
      }
    }).catch((_) => {
      // The error is already logged, but Node requires all rejected promises to be caught.
    });

    this.socket.on("status_change", (status, message) => {
      this.updateStatus(status, message);
    });

    this.socket.on("data", (data) => {
      // Note: 'data' is an ArrayBuffer

      if (typeof data !== "object" || data.length < 4) {
        // Unknown or invalid response
        return;
      }

      switch (this.config.protocol) {
        case this.PROTOCOL_2000:
          //this.receivedData2000(data);
          let chunk = data.slice(0, 4);
          if (chunk[0] < this.MSB) {
            let cmdstring = '';

            for (let i = 0; i < 3; i++) {
              cmdstring += (Number(chunk[i]) + ',');
            }
            cmdstring += (Number(chunk[3]));
            
            this.log('debug', 'RXD Protocol 2000 data: ' + cmdstring);
            this.receivedData2000(chunk);
          }
          break;

        case this.PROTOCOL_3000:
          // data may come in as a multiline response to the request. Handle
          //  each line separately.
          // TODO: Add support for commands (e.g. HELP) returning multi-line responses
          this.log('debug', 'RXD Protocol 3000: ' + data);
          data = data.toString().split("\r\n");

          for (var i = 0; i < data.length; i++) {
            if (data[i].length !== 0) {
              this.receivedData3000(data[i]);
            }
          }
          break;
      }
    });
  }

  /**
   * Handles a response from a Protocol 2000 matrix.
   *
   * @param data     The data received from the matrix (ArrayBuffer)
   */
  receivedData2000(data) {
    // The response to a command returns the first byte with the second most
    //  significant bit on. If we turn that second bit off, we can compare the
    //  first byte of the response to the first byte of the command sent to see
    //  what the response is for.

    switch (data[0] ^ 64) {
      case this.DEFINE_MACHINE:
        // Turn off the MSB to get the actual count of this capability.
        let count = data[2] ^ this.MSB;

        // Turn off the MSB of the second byte to see what the capability
        //  response is actually for.
        switch (data[1] ^ this.MSB) {
          case this.CAPS_VIDEO_INPUTS:
            this.log("info", `Detected: ${count} inputs.`);
            this.config.inputCount = count;
            break;

          case this.CAPS_VIDEO_OUTPUTS:
            this.log("info", `Detected: ${count} outputs.`);
            this.config.outputCount = count;
            break;

          case this.CAPS_SETUPS:
            this.log("info", `Detected: ${count} presets.`);
            this.config.setupsCount = count;
            break;
        }

        // Decrement the counter now that it responded. Save the config
        //  if all the requests responded.
        if (--this.capabilityWaitingResponsesCounter === 0) {
          // Update the actions now that the new capabilities have been stored.
          this.actions();
          this.saveConfig(this.config);
          this.log("info", `Config saved.`);
        }
        break;
    }

    // Log any error message
    //
    // Protocol 2000 Error messages
    //
    // 0 - Error
    // 1 - Invalid Instruction
    // 2 - Out of range
    // 3 - Machine busy
    // 4 - No card
    // 5 - Adress out of range
    // 6 - Data out of range
    // 7 - Machine busy

    switch (data[0]) {
      case this.ERROR_2000:
        let count = data[2] ^ this.MSB;
        this.log("debug", `Received Protocol 2000 Error / Busy: ${count}`);
        break;
    }

  }

  /**
   * Handles a response from a Protocol 3000 matrix.
   *
   * @param data     The data received from the matrix (string)
   */
  receivedData3000(data) {
    // Decrement the counter now that it responded.
    --this.capabilityWaitingResponsesCounter;

    // Response will look like: ~01@COMMAND PARAMETERS
    var response = data.match(/^~\d+@([\w-]+)\s(.*)/);
    if (response === null || response.length !== 3) {
      // Bad response. Log and abort.
      this.log("error", `Error parsing response: ${data}`);
      return;
    }

    switch (response[1]) {
      case "MODEL":
        let match = data.match(/[A-Z]+-[A-Z0-9]+/);
        this.matrixModel = match[0];
        if (match) {
          this.log("debug", `Model: ${this.matrixModel}`);
        }
        break;

      case "INFO-IO":
        // response[2] will look like: IN 11,OUT 9
        var io = response[2].match(/IN (\d+),OUT (\d+)/);
        if (io === null || io.length !== 3) {
          this.log("error", "Error parsing input/output response.");
        }

        if (this.config.inputCount === 0) {
          this.log("info", `Detected: ${io[1]} inputs.`);
          this.config.inputCount = parseInt(io[1]);
        }
        if (this.config.outputCount === 0) {
          this.log("info", `Detected: ${io[2]} outputs.`);
          this.config.outputCount = parseInt(io[2]);
        }
        break;

      case "INFO-PRST":
        // response[2] will look like: VID 60,AUD 0. Only care about video presets.
        var prst = response[2].match(/VID (\d+)/);
        if (prst === null || prst.length !== 2) {
          this.log("error", "Error parsing presets response.");
        }

        if (this.config.setupsCount === 0) {
          this.log("info", `Detected: ${prst[1]} presets.`);
          this.config.setupsCount = parseInt(prst[1]);
        }
        break;
    }


    // Save the config if all the requests responded.
    if (this.capabilityWaitingResponsesCounter === 0) {
      // Update the actions now that the new capabilities have been stored.
      this.actions();
      this.saveConfig(this.config);
      this.log("info", `Config saved.`);
    }

    // Log any error message e.g. ~01@ROUTE ERR 003 is Parameter out of range
    //
    // Protocol 3000 Error messages
    //
    // P3K_NO_ERROR 	0 	No error 
    // ERR_PROTOCOL_SYNTAX 	1 	Protocol syntax 
    // ERR_COMMAND_NOT_AVAILABLE 	2 	Command not available 
    // ERR_PARAMETER_OUT_OF_RANGE 	3 	Parameter out of range 
    // ERR_UNAUTHORIZED_ACCESS 	4 	Unauthorized access 
    // ERR_INTERNAL_FW_ERROR 	5 	Internal FW error 
    // ERR_BUSY 	6 	Protocol busy 
    // ERR_WRONG_CRC 	7 	Wrong CRC 
    // ERR_TIMEDOUT 	8 	Timeout 
    // ERR_RESERVED 	9 	(Reserved) 
    // ERR_FW_NOT_ENOUGH_SPACE 	10 	Not enough space for data (firmware, FPGA…) 
    // ERR_FS_NOT_ENOUGH_SPACE 	11 	Not enough space - file system 
    // ERR_FS_FILE_NOT_EXISTS 	12 	File does not exist 
    // ERR_FS_FILE_CANT_CREATED 	13 	File can’t be created 
    // ERR_FS_FILE_CANT_OPEN 	14 	File can’t open 
    // ERR_RESERVED_1 	15 	(Reserved) 
    // ERR_RESERVED_2 	16 	(Reserved) 
    // ERR_RESERVED_3 	17 	(Reserved) 
    // ERR_RESERVED_4 	18 	(Reserved) 
    // ERR_RESERVED_5 	19 	(Reserved) 
    // ERR_RESERVED_6 	20 	(Reserved) 
    // ERR_PACKET_CRC 	21 	Packet CRC error 
    // ERR_PACKET_MISSED 	22 	Packet number isn't expected (missing packet) 
    // ERR_PACKET_SIZE 	23 	Packet size is wrong 
    // ERR_RESERVED_7 	24 	(Reserved) 
    // ERR_RESERVED_8 	25 	(Reserved) 
    // ERR_RESERVED_9 	26 	(Reserved) 
    // ERR_RESERVED_10 	27 	(Reserved) 
    // ERR_RESERVED_11 	28 	(Reserved) 
    // ERR_RESERVED_12 	29 	(Reserved) 
    // ERR_EDID_CORRUPTED 	30 	EDID corrupted 
    // ERR_NON_LISTED 	31 	Device specific errors 
    // ERR_SAME_CRC 	32 	File has the same CRC – no changed 
    // ERR_WRONG_MODE 	33 	Wrong operation mode 
    // ERR_NOT_CONFIGURED 	34 	Device/chip was not initialized 
  }

  /**
   * Returns if the socket is connected.
   *
   * @returns      If the socket is connected
   */
  isConnected() {
    switch (this.config.connectionProtocol) {
      case this.CONNECT_TCP:
        return this.socket?.isConnected ?? false;

      case this.CONNECT_UDP:
        return true;
    }

    return false;
  }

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
        width: 4,
        regex: Regex.IP,
      },
      {
        type: "dropdown",
        id: "protocol",
        label: "Protocol",
        default: this.PROTOCOL_3000,
        width: 4,
        choices: [
          { id: this.PROTOCOL_2000, label: "Protocol 2000" },
          { id: this.PROTOCOL_3000, label: "Protocol 3000" },
        ],
      },
      {
        type: "dropdown",
        id: "connectionProtocol",
        label: "TCP or UDP",
        default: this.CONNECT_TCP,
        width: 4,
        choices: [
          { id: this.CONNECT_TCP, label: "TCP (Port 5000)" },
          { id: this.CONNECT_UDP, label: "UDP (Port 50000)" },
        ],
      },
      {
        type: "static-text",
        id: "info",
        width: 12,
        label: "Counts",
        value:
          "Set the number of inputs, outputs, and presets the matrix supports. " +
          "Leave a field blank to auto-detect their values.",
      },
      {
        type: "textinput",
        id: "inputCount",
        label: "Input count",
        default: "0",
        width: 2,
        regex: "/^\\d*$/",
      },
      {
        type: "textinput",
        id: "outputCount",
        label: "Output count",
        default: "0",
        width: 2,
        regex: "/^\\d*$/",
      },
      {
        type: "textinput",
        id: "setupsCount",
        label: "Preset count",
        default: "0",
        width: 2,
        regex: "/^\\d*$/",
      },
      {
        type: "static-text",
        id: "info",
        width: 12,
        label: "Customize",
        value:
          "Different matrices may use different commands. Customize them here. Leave default if unsure.",
      },
      {
        type: "dropdown",
        id: "customizeRoute",
        label: "Route command",
        default: this.ROUTE_VID,
        width: 4,
        choices: [
          { id: this.ROUTE_ROUTE, label: "#ROUTE" },
          { id: this.ROUTE_VID, label: "#VID" },
        ],
      },
      {
        type: "dropdown",
        id: "customizeDisconnect",
        label: "Disconnect parameter",
        default: this.DISCONNECT_0,
        width: 4,
        choices: [
          { id: this.DISCONNECT_0, label: "0 (most common)" },
          { id: this.DISCONNECT_INP1, label: "Number of inputs +1" },
        ],
      },
    ];
  }

  /**
   * Cleanup when the module gets deleted.
   */
  async destroy() {
    this.log("debug", "destroy");

    if (this.socket !== undefined) {
      this.socket.destroy();
      delete this.socket;
    }
  }

  /**
   * Creates the actions for this module.
   */
  actions() {
    let inputOpts = [{ id: "0", label: "Off" }];
    let outputOpts = [{ id: "0", label: "All" }];
    let setups = [];

    // Set some sane minimum/maximum values on the capabilities
    let inputCount = Math.min(64, Math.max(1, this.config.inputCount));
    let outputCount = Math.min(64, Math.max(1, this.config.outputCount));
    let setupsCount = Math.min(64, Math.max(1, this.config.setupsCount));

    // Build the inputs, outputs, and setups
    for (let i = 1; i <= inputCount; i++) {
      inputOpts.push({ id: i, label: `Input ${i}` });
    }
    for (let i = 1; i <= outputCount; i++) {
      outputOpts.push({ id: i, label: `Output ${i}` });
    }
    for (let i = 1; i <= setupsCount; i++) {
      setups.push({ id: i, label: `Preset ${i}` });
    }

    /**
     * Formats the command as per the Kramer 2000 or 3000 protocol.
     *
     * @param instruction    String or base 10 instruction code for the command
     * @param paramA         String or base 10 parameter A for the instruction
     * @param paramB         String or base 10 parameter B for the instruction
     * @param machine        String or base 10 for the machine to target
     * @returns              The built command to send
     */
    const makeCommand = (instruction, paramA, paramB, machine) => {
      switch (this.config.protocol) {
        case this.PROTOCOL_2000:
          return Buffer.from([
            parseInt(instruction, 10),
            this.MSB + parseInt(paramA || 0, 10),
            this.MSB + parseInt(paramB || 0, 10),
            this.MSB + parseInt(machine || 1, 10),
          ]);

        case this.PROTOCOL_3000:
          switch (instruction) {
            case this.DEFINE_MACHINE:
              switch (paramA) {
                case this.CAPS_VIDEO_INPUTS:
                case this.CAPS_VIDEO_OUTPUTS:
                  // Are combined into one instruction in Protocol 3000
                  return "#INFO-IO?\r";

                case this.CAPS_SETUPS:
                  return "#INFO-PRST?\r";
              }
              break;

            case this.SWITCH_AUDIO:
              // paramA = inputs
              // paramB = outputs

              if (paramA === "0") {
                paramA = getDisconnectParameter();
              }

              if (paramB === "0") {
                // '0' means route to all outputs
                paramB = "*";
              }

              switch (this.config.customizeRoute) {
                case this.ROUTE_ROUTE:
                  // TODO: Shall counting form 0 (zero) and layer 12 be supported?
                  return `#ROUTE 1,${paramB},${paramA}\r`;

                default:
                  this.log(
                    "info",
                    "Audio can only be switched using the #ROUTE command."
                  );
                  return null;
              }
              break;

            case this.SWITCH_VIDEO:
              // paramA = inputs
              // paramB = outputs

              if (paramA === "0") {
                paramA = getDisconnectParameter();
              }

              if (paramB === "0") {
                // '0' means route to all outputs
                paramB = "*";
              }

              switch (this.config.customizeRoute) {
                case this.ROUTE_ROUTE:
                  let paramLayer = 1; // Default routing layer in Protocol 3000
                  //
                  // VP-440
                  // #ROUTE P1,P2,P3<CR>
                  // P1 (Layer number) - 12=Video+Audio
                  // P2 - 1=Scaler
                  // P3 (Route from, valid values are in accordance to the selected layer and Route to selected according to P1 and P2)
                  // video inputs = 0 (HDMI 1), 1 (HDMI 2), 2 (HDMI 3), 3 (HDMI 4), 4 (PC 1), 5 (PC 2)
                  //
                  // VP-440X
                  // #ROUTE layer_type,out_index,in_index<CR>
                  // layer_type Layer Enumeration
                  // 1 - Video+Audio
                  // out_index - 1
                  // in_index - Source id
                  // 1 - HDMI 1
                  // 2 - HDMI 2
                  // 3 - HDMI 3
                  // 4 - HDMI 4
                  // 5 - PC
                  //
                  // VP-428H2
                  // P1 - Layer number: 12 (Video+Audio)
                  // P2 - 1 (Scaler)
                  // P3 - Video inputs: 0 (DP), 1 (HDMI), 2 (PC)
                  //
                  // VP-444
                  // P1 (Layer number) -12=Video+Audio
                  // P2 - 1=Scaler
                  // P3 (Route from, valid values are in accordance to the selected layer and Route to selected according to
                  // P1 and P2) - video inputs = (0~11);
                  //
                  // VP-440H2
                  // #ROUTE layer,dest,src<CR>
                  // layer - 1 (video + audio)
                  // dest - 1 (HDMI OUT)
                  // src - input number: 0 (HDMI IN 1), 1 (HDMI IN 2), 2 (HDMI IN 3), 3 (HDBT IN), 4 (PC IN)

                  switch (this.matrixModel) {
                    case "VP-428H2":
                    case "VP-440":
                    case "VP-444":
                      paramLayer = 12; // Routing layer 12 is used
                      paramA--; // Input numbering starts on 0 (zero)
                      break;

                    case "VP-440H2": //
                      paramA--; // Input numbering starts on 0 (zero)
                      break;

                    default:
                      break;
                  }
                  return `#ROUTE ${paramLayer},${paramB},${paramA}\r`;

                case this.ROUTE_VID:
                default:
                  // #VID in>out<CR>
                  // in - input number or '0' to disconnect output
                  // > - connection character between in and out parameters
                  // out - output number or '*' for all outputs
                  // #VID 1>3<CR>
                  return `#VID ${paramA}>${paramB}\r`;

              }
              break;

            case this.STORE_SETUP:
              return `#PRST-STO ${paramA}\r`;

            case this.DELETE_SETUP:
              this.log(
                "info",
                "Deleting presets is not supported on Protocol 3000 matrices."
              );
              return;

            case this.RECALL_SETUP:
              return `#PRST-RCL ${paramA}\r`;

            case this.FRONT_PANEL:
              return `#LOCK-FP ${paramA}\r`;
          }

          break;
      }
    };

    /**
     * Difference matrices use different command to issue a disconnect.
     * Return the command appropriate for the user's matrix.
     *
     * @returns              The parameter to disconnect the output
     */
    const getDisconnectParameter = () => {
      switch (this.config.customizeDisconnect) {
        case this.DISCONNECT_INP1:
          return this.config.inputCount + 1;

        case this.DISCONNECT_0:
        default:
          return "0";
      }
    };

    this.setActionDefinitions({
      switch_audio: {
        name: "Switch Audio",
        options: [
          {
            type: "dropdown",
            label: "Input #",
            id: "input",
            default: "0",
            choices: inputOpts,
          },
          {
            type: "dropdown",
            label: "Output #",
            id: "output",
            default: "0",
            choices: outputOpts,
          },
        ],
        callback: async (event) => {
          let cmd = makeCommand(
            this.SWITCH_AUDIO,
            event.options.input,
            event.options.output
          );
          this.sendData(cmd);
        },
      },
      switch_video: {
        name: "Switch Video",
        options: [
          {
            type: "dropdown",
            label: "Input #",
            id: "input",
            default: "0",
            choices: inputOpts,
          },
          {
            type: "dropdown",
            label: "Output #",
            id: "output",
            default: "0",
            choices: outputOpts,
          },
        ],
        callback: async (event) => {
          let cmd = makeCommand(
            this.SWITCH_VIDEO,
            event.options.input,
            event.options.output
          );
          this.sendData(cmd);
        },
      },
      switch_video_dynamic: {
        name: "Switch Video (Dynamic)",
        options: [
          {
            type: "textinput",
            useVariables: true,
            label: "Input #",
            id: "input",
            default: "0",
          },
          {
            type: "textinput",
            useVariables: true,
            label: "Output #",
            id: "output",
            default: "0",
          },
        ],
        callback: async (event) => {
          let input = parseInt(await this.parseVariablesInString(String(event.options.input).trim()));
          let output = parseInt(await this.parseVariablesInString(String(event.options.output).trim()));
          if (isNaN(input) || isNaN(output)){
            this.log('error', 'Switch Video: Input and Output must both be integers.');
          }
          else {
            let cmd = makeCommand(this.SWITCH_VIDEO, input, output);
            this.sendData(cmd);
          }
        },
      },
      switch_audio_dynamic: {
        name: "Switch Audio (Dynamic)",
        options: [
          {
            type: "textinput",
            useVariables: true,
            label: "Input #",
            id: "input",
            default: "0",
            regex: "/^\\d*$/",
          },
          {
            type: "textinput",
            useVariables: true,
            label: "Output #",
            id: "output",
            default: "0",
            regex: "/^\\d*$/",
          },
        ],
        callback: async (event) => {
          let input = parseInt(await this.parseVariablesInString(String(event.options.input).trim()));
          let output = parseInt(await this.parseVariablesInString(String(event.options.output).trim()));
          if (isNaN(input) || isNaN(output)){
            this.log('error', 'Switch Audio: Input and Output must both be integers.');
          }
          else {
            let cmd = makeCommand(this.SWITCH_AUDIO, input, output);
            this.sendData(cmd);
          }
        },
      },
      recall_setup: {
        name: "Recall Preset",
        options: [
          {
            type: "dropdown",
            label: "Preset",
            id: "setup",
            default: "1",
            choices: setups,
          },
        ],
        callback: async (event) => {
          let cmd = makeCommand(this.RECALL_SETUP, event.options.setup, 0);
          this.sendData(cmd);
        },
      },
      store_setup: {
        name: "Store Preset",
        options: [
          {
            type: "dropdown",
            label: "Preset",
            id: "setup",
            default: "1",
            choices: setups,
          },
        ],
        callback: async (event) => {
          let cmd = makeCommand(
            this.STORE_SETUP,
            event.options.setup,
            0 /* STORE */
          );
          this.sendData(cmd);
        },
      },
      delete_setup: {
        name: "Delete Preset",
        options: [
          {
            type: "dropdown",
            label: "Preset",
            id: "setup",
            default: "1",
            choices: setups,
          },
        ],

        callback: async (event) => {
          // Not a bug. The command to delete a setup is to store it.
          let cmd = makeCommand(
            this.STORE_SETUP,
            event.options.setup,
            1 /* DELETE */
          );
          this.sendData(cmd);
        },
      },
      front_panel: {
        name: "Front Panel Lock",
        options: [
          {
            type: "dropdown",
            label: "Status",
            id: "status",
            default: "0",
            choices: [
              { id: "0", label: "Unlock" },
              { id: "1", label: "Lock" },
            ],
          },
        ],
        callback: async (event) => {
          let cmd = makeCommand(this.FRONT_PANEL, event.options.status, 0);
          this.sendData(cmd);
        },
      },
    });
  }
}

runEntrypoint(KramerInstance, []);

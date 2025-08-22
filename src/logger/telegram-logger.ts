const axios = require("axios");

const LoggerLevel = {
  Debug: 0,
  Info: 1,
  Error: 2,
  Order: 3,
  Profit: 4,
  Loss: 5
};

class TelegramLogger {
  static _instance: TelegramLogger | null = null;
  _baseUrl = "https://api.telegram.org/bot";
  _chatId: string | null = null;

  /**
   * @param {String} token should get from https://t.me/BotFather
   * @param {Number} chatId should get using https://t.me/MyIdBot
   */
  constructor(token: string, chatId: string) {
    this._init(token, chatId);
    this._chatId = chatId;
  }

  async _init(token: string, chatId: string) {
    try {
      this._baseUrl += token;
      const resp = await axios.get(`${this._baseUrl}/getMe`);
      if (resp.data.ok) {
        console.log("Finish initialize Telegram Logger");
      }
    } catch (error: any) {
      throw new Error(JSON.stringify(error.message || error, null, 2));
    }
    return this;
  }

  static getInstance() {
    if (!TelegramLogger._instance) {
      const token = process.env.TELEGRAM_LOGGER_TOKEN || "";
      const chatId = process.env.TELEGRAM_LOGGER_CHATID || "";
      console.log("token", token);
      console.log("chatId", chatId);
      TelegramLogger._instance = new TelegramLogger(token, chatId);
    }
    return TelegramLogger._instance;
  }

  _format = (level: number, content: any) => {
    let head = "";
    switch (level) {
      case LoggerLevel.Debug:
        head = `⚙️ ${this.debug.name.toUpperCase()}\n`;
        break;
      case LoggerLevel.Error:
        head = `🔥 ${this.error.name.toUpperCase()}\n`;
        break;
      case LoggerLevel.Order:
        head = `🧾️ Order\n`;
        break;
      case LoggerLevel.Profit:
        head = `💰💰💰 Take Profit 💰💰💰\n`;
        break;
      case LoggerLevel.Loss:
        head = `💔💔💔 Loss 💔💔💔\n`;
        break;
      default:
        head = `ℹ️ ${this.info.name.toUpperCase()}\n`;
        break;
    }
    const mentions: string[] = [];
    return (
      `<b>${head}</b>\n` +
      `<pre>${content.reduce((message: string, current: any, i: number, body: any) => {
        if (typeof current === "object") {
          message += `\n${JSON.stringify(current, null, !Array.isArray(current) ? 2 : 0)}${
            i < body.length - 1 ? "\n" : ""
          }`;
        } else {
          if (/^@[\w\d_]+/i.test(current)) {
            const mentionList = current
              .split(" ")
              .filter((msg: string) => /^@[\w\d_]+/i.test(msg))
              .flat(Infinity)
              .join(" ");
            mentions.push(mentionList);
            const partsOfLog = current
              .split(" ")
              .filter((msg: string) => !/^@[\w\d_]+/i.test(msg))
              .join(" ");
            message += partsOfLog ? `${partsOfLog} ` : "";
          } else {
            message += `${current} `;
          }
        }
        return message;
      }, "")}</pre>\n\n` +
      mentions.join(" ")
    );
  };

  _sendMessage = async (type: number, data: any) => {
    try {
      await axios.post(`${this._baseUrl}/sendMessage`, {
        chat_id: this._chatId,
        text: this._format(type, data),
        parse_mode: "HTML",
      });
    } catch (error: any) {
      throw new Error(JSON.stringify(error.message || error, null, 2));
    }
  };

  message = async(txt: string) => {
    try {
      await axios.post(`${this._baseUrl}/sendMessage`, {
        chat_id: this._chatId,
        text: txt,
      });
    } catch (error: any) {
      throw new Error(JSON.stringify(error.message || error, null, 2));
    }
  }

  debug(...data: any[]) {
    return this._sendMessage(LoggerLevel.Debug, data);
  }

  error(...data: any[]) {
    return this._sendMessage(LoggerLevel.Error, data);
  }

  info(...data: any[]) {
    return this._sendMessage(LoggerLevel.Info, data);
  }

  order(...data: any[]) {
    return this._sendMessage(LoggerLevel.Order, data);
  }

  profit(...data: any[]) {
    return this._sendMessage(LoggerLevel.Profit, data);
  }

  loss(...data: any[]) {
    return this._sendMessage(LoggerLevel.Loss, data);
  }
}

const TeleLogger = TelegramLogger.getInstance();

export default TeleLogger;
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

@Injectable()
export class AppLinksService {
  private readonly appUrl: string

  constructor(config: ConfigService) {
    this.appUrl = config.getOrThrow<string>('APP_URL')
  }

  url(path: string): string {
    return new URL(path, this.appUrl).toString()
  }

  withToken(path: string, token: string): string {
    return `${this.url(path)}#token=${token}`
  }
}

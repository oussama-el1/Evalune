import {
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common'
import { Roles } from '../../common/decorators/roles.decorators'
import { RolesGuard } from '../../common/guards/roles.guard'




@UseGuards(RolesGuard)
@Controller('admin')
@Roles('admin')
export class AdminController
{

    @Get('dashboard')
    async getDashboard()
    {

    }

    @Get('users')
    async getUsers()
    {

    }

    @Get('users/:userId')
    async getUserById(@Param('userId') userID : string)
    {

    }

    @Patch('users/:userId')
    async patchUserById(@Param('userId') userID : string)
    {

    }


    @Delete('users/:userId')
    async deleteById(@Param('userId') userID : string)
    {

    }


    @Patch('users/:userId/role')
    async patchUserRoleById(@Param('userId') userID : string)
    {

    }

    @Post('users/:userId/suspend')
    async postUserSuspend(@Param('userId') userID : string)
    {

    }
    @Post('users/:userId/restore')
    async  postUserRestore(@Param('userId') userID : string)
    {

    }

    @Get('organizations')
    async getOrganization()
    {

    }

    @Get('audit-events')
    async getAudit_Events()
    {

    }

}

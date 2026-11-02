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
@Roles('ADMIN')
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
    async PatchUserById(@Param('userId') userID : string)
    {

    }


    @Delete('users/:userId')
    async DeleteById(@Param('userId') userID : string)
    {

    }


    @Patch('users/:userId/role')
    async PatchUserRoleById(@Param('userId') userID : string)
    {

    }

    @Post('users/:userId/suspend')
    async PostUserSuspend(@Param('userId') userID : string)
    {

    }
    @Post('users/:userId/restore')
    async  PostUserRestore(@Param('userId') userID : string)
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
